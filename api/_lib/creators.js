// The creator leaderboard endpoints, written as plain functions: (request, deps) -> Response.
// api/creators.js wires them to the real database and YouTube; the tests pass fakes.
//
// What this does: keeps a private list of creators a person follows and records their public
// numbers over time. YouTube numbers come from YouTube's public channel statistics. Instagram
// numbers are typed in by the person and are labelled as unverified in the app.

import { fail, json, readJson, requireUser } from './runtime.js'

// Keep in step with enforce_creator_cap() in supabase/migrations/0008_creator_leaderboard.sql.
export const MAX_TRACKED = 25
// YouTube numbers are refreshed at most this often per creator, which keeps the free quota safe.
export const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000
// Manually typed numbers can be updated at most once a minute per creator.
export const MANUAL_MIN_GAP_MS = 60 * 1000
export const GROWTH_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
export const PLATFORMS = ['youtube', 'instagram']

const MAX_COUNT = 2_000_000_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HANDLE_RULES = { youtube: /^[a-z0-9._-]{3,30}$/, instagram: /^[a-z0-9._]{1,30}$/ }
const HANDLE_IN_URL = { youtube: /youtube\.com\/@([^/?#\s]+)/i, instagram: /instagram\.com\/([^/?#\s]+)/i }

// Accepts "@name", "name" or a profile link and returns the clean lower-case handle, or ''.
export function parseHandle(platform, input) {
  if (typeof input !== 'string') return ''
  let text = input.trim()
  const fromUrl = HANDLE_IN_URL[platform]?.exec(text)
  if (fromUrl) text = fromUrl[1]
  const handle = text.replace(/^@+/, '').toLowerCase()
  return HANDLE_RULES[platform]?.test(handle) ? handle : ''
}

// A whole number from a number or numeric string, or null when it is not one we accept.
export function readCount(value) {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(String(value).replace(/[,\s]/g, ''))
  return Number.isInteger(number) && number >= 0 && number <= MAX_COUNT ? number : null
}

const toNumber = (value) => (value === undefined || value === null || value === '' ? null : Number(value))

// ---- YouTube ----------------------------------------------------------------------------

// Reads public channel statistics with the server's API key. The key goes in a header, so it
// never appears in a URL or a log line.
export function createYouTubeClient({ apiKey, fetchImpl = fetch }) {
  async function request(params) {
    const url = `https://www.googleapis.com/youtube/v3/channels?${new URLSearchParams({ part: 'snippet,statistics', ...params })}`
    const response = await fetchImpl(url, { headers: { 'x-goog-api-key': apiKey } })
    if (!response.ok) {
      const error = new Error(`YouTube request failed (${response.status})`)
      error.code = response.status === 403 || response.status === 429 ? 'quota' : 'upstream'
      throw error
    }
    const body = await response.json()
    return (body.items || []).map((item) => ({
      externalId: item.id,
      name: item.snippet?.title || '',
      handle: (item.snippet?.customUrl || '').replace(/^@/, '').toLowerCase(),
      // YouTube hides the subscriber count for some channels.
      audience: item.statistics?.hiddenSubscriberCount ? null : toNumber(item.statistics?.subscriberCount),
      views: toNumber(item.statistics?.viewCount),
      videos: toNumber(item.statistics?.videoCount),
    }))
  }
  return {
    async byHandle(handle) {
      return (await request({ forHandle: `@${handle}` }))[0] || null
    },
    async byIds(ids) {
      const found = new Map()
      for (let i = 0; i < ids.length; i += 50) {
        for (const channel of await request({ id: ids.slice(i, i + 50).join(','), maxResults: '50' })) found.set(channel.externalId, channel)
      }
      return found
    },
  }
}

// ---- The database, as questions -----------------------------------------------------------

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createCreatorStore(rest) {
  return {
    async list(userId) {
      return (await rest.select('tracked_creators', `user_id=${eq(userId)}&order=created_at.asc`)) || []
    },
    async get(userId, id) {
      const rows = await rest.select('tracked_creators', `user_id=${eq(userId)}&id=${eq(id)}&limit=1`)
      return rows?.[0] || null
    },
    async snapshotsSince(creatorIds, sinceIso) {
      if (!creatorIds.length) return []
      const ids = creatorIds.map(encodeURIComponent).join(',')
      return (await rest.select('creator_snapshots', `creator_id=in.(${ids})&taken_at=gte.${encodeURIComponent(sinceIso)}&order=taken_at.asc&select=creator_id,audience,views,taken_at`)) || []
    },
    async insertCreator(row) {
      return (await rest.insert('tracked_creators', row))?.[0]
    },
    async updateCreator(userId, id, values) {
      await rest.patch('tracked_creators', `user_id=${eq(userId)}&id=${eq(id)}`, values)
    },
    async addSnapshot(row) {
      await rest.insert('creator_snapshots', row)
    },
    async lastSnapshotAt(creatorId) {
      const rows = await rest.select('creator_snapshots', `creator_id=${eq(creatorId)}&order=taken_at.desc&limit=1&select=taken_at`)
      return rows?.[0]?.taken_at || null
    },
    async removeCreator(userId, id) {
      await rest.remove('tracked_creators', `user_id=${eq(userId)}&id=${eq(id)}`)
    },
  }
}

// ---- Endpoints ----------------------------------------------------------------------------

function publicCreator(row, growth = null) {
  return {
    id: row.id,
    platform: row.platform,
    handle: row.handle,
    name: row.display_name || row.handle,
    source: row.source,
    audience: row.audience,
    views: row.views,
    videos: row.videos,
    checkedAt: row.checked_at,
    growth,
  }
}

// Change since the oldest reading in the last 30 days, when there are at least two readings.
function growthFor(row, snapshots) {
  if (snapshots.length < 2) return null
  const first = snapshots[0]
  const diff = (now, then) => (now === null || then === null ? null : now - then)
  return { audience: diff(row.audience, first.audience), views: diff(row.views, first.views), since: first.taken_at }
}

export async function handleCreatorsRead(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response

  const rows = await deps.store.list(auth.user.id)
  const since = new Date(deps.now() - GROWTH_WINDOW_MS).toISOString()
  const snapshots = await deps.store.snapshotsSince(rows.map((row) => row.id), since)
  const byCreator = new Map()
  for (const snapshot of snapshots) byCreator.set(snapshot.creator_id, [...(byCreator.get(snapshot.creator_id) || []), snapshot])

  return json(200, {
    creators: rows.map((row) => publicCreator(row, growthFor(row, byCreator.get(row.id) || []))),
    youtubeConfigured: Boolean(deps.youtube),
    maxTracked: MAX_TRACKED,
  })
}

const needYouTube = (deps) =>
  deps.youtube ? null : fail(503, 'youtube_not_configured', 'YouTube numbers are not set up on this server yet.')

function youtubeProblem(error) {
  if (error?.code === 'quota') return fail(503, 'youtube_busy', 'YouTube is not answering right now. Please try again later.')
  throw error
}

async function addCreator(auth, body, deps) {
  const { platform } = body
  if (!PLATFORMS.includes(platform)) return fail(400, 'bad_platform', 'Choose YouTube or Instagram.')
  const typedHandle = parseHandle(platform, body.handle)
  if (!typedHandle) return fail(400, 'bad_handle', 'Enter a valid handle, for example @name.')

  const existing = await deps.store.list(auth.user.id)
  if (existing.length >= MAX_TRACKED) return fail(409, 'limit_reached', `You can track up to ${MAX_TRACKED} creators. Remove one to add another.`)
  if (existing.some((row) => row.platform === platform && row.handle === typedHandle)) return fail(409, 'already_tracked', 'You are already tracking this creator.')

  const now = new Date(deps.now()).toISOString()
  let values
  if (platform === 'youtube') {
    const missing = needYouTube(deps)
    if (missing) return missing
    let channel
    try {
      channel = await deps.youtube.byHandle(typedHandle)
    } catch (error) {
      return youtubeProblem(error)
    }
    if (!channel) return fail(404, 'creator_not_found', 'No YouTube channel was found for that handle.')
    if (existing.some((row) => row.external_id === channel.externalId)) return fail(409, 'already_tracked', 'You are already tracking this creator.')
    values = { handle: channel.handle || typedHandle, display_name: channel.name.slice(0, 80), external_id: channel.externalId, source: 'api', audience: channel.audience, views: channel.views, videos: channel.videos, checked_at: now }
  } else {
    const audience = readCount(body.followers)
    if (audience === null) return fail(400, 'bad_number', 'Enter the follower count as a whole number.')
    const views = readCount(body.views)
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
    values = { handle: typedHandle, display_name: name, external_id: '', source: 'manual', audience, views, videos: null, checked_at: now }
  }

  const created = await deps.store.insertCreator({ user_id: auth.user.id, platform, ...values })
  await deps.store.addSnapshot({ creator_id: created.id, audience: created.audience, views: created.views, taken_at: now })
  return json(201, { creator: publicCreator(created) })
}

async function refreshCreators(auth, deps) {
  const tracked = (await deps.store.list(auth.user.id)).filter((row) => row.source === 'api')
  const now = deps.now()
  const stale = tracked.filter((row) => !row.checked_at || now - Date.parse(row.checked_at) >= REFRESH_AFTER_MS)
  if (!stale.length) return json(200, { refreshed: 0, skipped: tracked.length })

  const missing = needYouTube(deps)
  if (missing) return missing
  let found
  try {
    found = await deps.youtube.byIds(stale.map((row) => row.external_id))
  } catch (error) {
    return youtubeProblem(error)
  }

  const stamp = new Date(now).toISOString()
  let refreshed = 0
  for (const row of stale) {
    const channel = found.get(row.external_id)
    if (!channel) continue
    await deps.store.updateCreator(auth.user.id, row.id, { audience: channel.audience, views: channel.views, videos: channel.videos, display_name: channel.name.slice(0, 80) || row.display_name, checked_at: stamp })
    await deps.store.addSnapshot({ creator_id: row.id, audience: channel.audience, views: channel.views, taken_at: stamp })
    refreshed += 1
  }
  return json(200, { refreshed, skipped: tracked.length - refreshed })
}

async function recordNumbers(auth, body, deps) {
  if (typeof body.creatorId !== 'string' || !UUID.test(body.creatorId)) return fail(400, 'bad_request', 'Choose a creator.')
  const creator = await deps.store.get(auth.user.id, body.creatorId)
  if (!creator) return fail(404, 'not_found', 'That creator is not in your list.')
  if (creator.source !== 'manual') return fail(400, 'not_manual', 'This creator is refreshed automatically.')
  const audience = readCount(body.followers)
  if (audience === null) return fail(400, 'bad_number', 'Enter the follower count as a whole number.')
  const views = readCount(body.views)

  const now = deps.now()
  const last = await deps.store.lastSnapshotAt(creator.id)
  if (last && now - Date.parse(last) < MANUAL_MIN_GAP_MS) return fail(429, 'too_soon', 'You just updated this creator. Wait a minute and try again.')

  const stamp = new Date(now).toISOString()
  await deps.store.updateCreator(auth.user.id, creator.id, { audience, views, checked_at: stamp })
  await deps.store.addSnapshot({ creator_id: creator.id, audience, views, taken_at: stamp })
  return json(200, { creator: publicCreator({ ...creator, audience, views, checked_at: stamp }) })
}

async function removeCreator(auth, body, deps) {
  if (typeof body.creatorId !== 'string' || !UUID.test(body.creatorId)) return fail(400, 'bad_request', 'Choose a creator.')
  if (!(await deps.store.get(auth.user.id, body.creatorId))) return fail(404, 'not_found', 'That creator is not in your list.')
  await deps.store.removeCreator(auth.user.id, body.creatorId)
  return json(200, { removed: true })
}

// POST { action: "add" | "refresh" | "record" | "remove", ... }
export async function handleCreatorsChange(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'Send a JSON body.')

  switch (body.action) {
    case 'add': return addCreator(auth, body, deps)
    case 'refresh': return refreshCreators(auth, deps)
    case 'record': return recordNumbers(auth, body, deps)
    case 'remove': return removeCreator(auth, body, deps)
    default: return fail(400, 'bad_request', 'Unknown action.')
  }
}
