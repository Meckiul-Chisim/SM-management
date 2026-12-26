// The members leaderboard endpoints, written as plain functions: (request, deps) -> Response.
//
// Anyone can read the board, no sign-in needed. It only ever returns public fields: a rank,
// a name (the YouTube handle of the channel, or "Creator" plus a short code), the highest views
// and the platform.
//
// Views are READ FROM YOUTUBE, never typed, and nothing is pasted per post. A member saves their
// channel @handle once and proves it is theirs by putting a short code in the channel's public
// description (the server reads the description with the API key). After that the server finds
// the channel's most-viewed recent video by itself. No account is connected.

import { createHash } from 'node:crypto'
import { randomBytes } from 'node:crypto'
import { parseHandle, publicHandle } from '../../src/utils/youtube.js'
import { fail, json, readJson } from './runtime.js'
import { YouTubeError } from './youtube.js'

export const BOARD_SIZE = 50
const RANK_LOOKUP_LIMIT = 1000
export const REFRESH_COOLDOWN_MS = 2 * 60 * 1000
export const CHECK_COOLDOWN_MS = 10 * 1000

// The short public code for a member. Must match the SQL in 0009_members_leaderboard.sql.
export const publicCode = (userId) => createHash('sha256').update(String(userId), 'utf8').digest('hex').slice(0, 5).toUpperCase()

// The handle is already cleaned by the database trigger (letters, digits, dot, underscore, dash).
const nameOf = (handle, code) => (handle ? `@${handle}` : `Creator ${code}`)

// Where the member is in the channel set-up, for their own screen only.
export function channelState(entry) {
  if (entry?.verified_at) return { status: 'verified', handle: entry.handle || '' }
  if (entry?.pending_channel_id && entry?.verify_code) return { status: 'pending', handle: entry.pending_handle || '', code: entry.verify_code }
  return { status: 'none' }
}

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createLeaderboardStore(rest) {
  return {
    async top(limit) {
      return (await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.0&order=top_views.desc,updated_at.asc&limit=${limit}&select=public_code,handle,top_views,top_platform`)) || []
    },
    async mine(userId) {
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=public_code,handle,hidden,top_views,top_platform,refreshed_at,checked_at,channel_id,verified_at,pending_channel_id,pending_handle,verify_code`)
      return rows?.[0] || null
    },
    // Who has already proved they own this channel, if anyone.
    async channelOwner(channelId) {
      const rows = await rest.select('leaderboard_entries', `channel_id=${eq(channelId)}&verified_at=not.is.null&limit=1&select=user_id`)
      return rows?.[0]?.user_id || null
    },
    async saveEntry(row) {
      await rest.upsert('leaderboard_entries', row, 'user_id')
    },
    async countAbove(views) {
      const rows = await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.${views}&select=user_id&limit=${RANK_LOOKUP_LIMIT}`)
      return rows?.length || 0
    },
  }
}

// GET: the public board, plus the caller's own listing when they send a sign-in token.
export async function handleBoardRead(request, deps) {
  const user = request.headers.get('authorization') ? await deps.authenticate(request) : null
  const rows = await deps.store.top(BOARD_SIZE)
  const entries = rows.map((row, index) => ({
    rank: index + 1,
    code: row.public_code,
    name: nameOf(row.handle, row.public_code),
    views: Number(row.top_views),
    platform: row.top_platform,
  }))

  const body = { entries }
  if (user) {
    const entry = await deps.store.mine(user.id)
    const code = entry?.public_code || publicCode(user.id)
    const views = Number(entry?.top_views || 0)
    const visible = Boolean(entry) && !entry.hidden && views > 0
    const above = visible ? await deps.store.countAbove(views) : null
    body.me = {
      code,
      name: nameOf(entry?.handle, code),
      views,
      platform: entry?.top_platform || '',
      rank: visible && above < RANK_LOOKUP_LIMIT ? above + 1 : null,
      channel: channelState(entry),
    }
  }

  // The anonymous board is the same for everyone, so it can be cached briefly.
  return json(200, body, { 'Cache-Control': user ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=300' })
}

const newCode = () => `tsoma-${randomBytes(4).toString('hex')}`
const recent = (stamp, ms) => Boolean(stamp) && Date.now() - Date.parse(stamp) < ms

// Reads the channel's recent uploads from YouTube and keeps the most viewed one.
async function readTopVideo(entry, userId, deps) {
  const channel = await deps.youtube.channelById(entry.channel_id)
  if (!channel) return fail(404, 'channel_not_found', 'That YouTube channel could not be found any more.')
  const ids = channel.uploads ? await deps.youtube.uploadIds(channel.uploads) : []
  const views = ids.length ? await deps.youtube.fetchViews(ids) : new Map()
  let best = null
  for (const [id, count] of views) if (!best || count > best.views) best = { id, views: count }
  const handle = publicHandle(channel.handle) || entry.handle || ''
  await deps.store.saveEntry({
    user_id: userId,
    public_code: entry.public_code || publicCode(userId),
    handle,
    top_views: best?.views || 0,
    top_platform: best ? 'YouTube' : '',
    top_video_id: best?.id || '',
    refreshed_at: new Date().toISOString(),
  })
  return json(200, { checked: true, videos: ids.length, views: best?.views || 0, handle })
}

// POST: set up the channel (start, verify, unlink) or refresh the views. Signed in only.
//   { action: 'start', handle }  look the channel up and give a code to put in its description
//   { action: 'verify' }         read the description, and if the code is there, link the channel
//   { action: 'unlink' }         forget the channel and take the member off the board
//   { action: 'refresh' }        (default) read the channel's views again, at most every 2 minutes
export async function handleBoardAct(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  if (!deps.youtube) return fail(503, 'youtube_not_configured', 'Views from YouTube are not switched on for this site yet.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  const action = typeof body.action === 'string' ? body.action : 'refresh'
  const entry = (await deps.store.mine(user.id)) || { public_code: publicCode(user.id) }
  const code = entry.public_code || publicCode(user.id)

  try {
    if (action === 'unlink') {
      await deps.store.saveEntry({
        user_id: user.id, public_code: code, channel_id: null, verified_at: null, pending_channel_id: null, pending_handle: '', verify_code: '',
        handle: '', top_views: 0, top_platform: '', top_video_id: '',
      })
      return json(200, { done: true })
    }

    if (action === 'start') {
      const handle = parseHandle(body.handle)
      if (!handle) return fail(400, 'bad_handle', 'Enter your YouTube handle, for example @yourchannel.')
      if (recent(entry.checked_at, CHECK_COOLDOWN_MS)) return fail(429, 'too_soon', 'Please wait a few seconds and try again.')
      const channel = await deps.youtube.channelByHandle(handle)
      if (!channel) return fail(404, 'channel_not_found', 'No YouTube channel was found with that handle.')
      const owner = await deps.store.channelOwner(channel.id)
      if (owner && owner !== user.id) return fail(409, 'channel_taken', 'That channel is already linked to another member.')
      const verifyCode = newCode()
      await deps.store.saveEntry({
        user_id: user.id, public_code: code, pending_channel_id: channel.id, pending_handle: publicHandle(channel.handle) || handle,
        verify_code: verifyCode, checked_at: new Date().toISOString(),
      })
      return json(200, { channel: { status: 'pending', handle: publicHandle(channel.handle) || handle, code: verifyCode } })
    }

    if (action === 'verify') {
      if (!entry.pending_channel_id || !entry.verify_code) return fail(400, 'nothing_to_verify', 'Start by entering your YouTube handle.')
      if (recent(entry.checked_at, CHECK_COOLDOWN_MS)) return fail(429, 'too_soon', 'Please wait a few seconds and try again.')
      const channel = await deps.youtube.channelById(entry.pending_channel_id)
      if (!channel) return fail(404, 'channel_not_found', 'That YouTube channel could not be found any more.')
      if (!channel.description.toLowerCase().includes(entry.verify_code.toLowerCase())) {
        await deps.store.saveEntry({ user_id: user.id, public_code: code, checked_at: new Date().toISOString() })
        return json(200, { verified: false, reason: 'code_not_found' })
      }
      const owner = await deps.store.channelOwner(channel.id)
      if (owner && owner !== user.id) return fail(409, 'channel_taken', 'That channel is already linked to another member.')
      const linked = { ...entry, channel_id: channel.id, handle: publicHandle(channel.handle) || entry.pending_handle || '' }
      await deps.store.saveEntry({
        user_id: user.id, public_code: code, channel_id: channel.id, verified_at: new Date().toISOString(),
        handle: linked.handle, pending_channel_id: null, pending_handle: '', verify_code: '', checked_at: new Date().toISOString(),
      })
      const read = await readTopVideo(linked, user.id, deps)
      const result = read.status === 200 ? await read.json() : {}
      return json(200, { verified: true, ...result })
    }

    // refresh
    if (!entry.verified_at || !entry.channel_id) return json(200, { checked: false, reason: 'no_channel' })
    if (recent(entry.refreshed_at, REFRESH_COOLDOWN_MS)) return json(200, { checked: false, reason: 'recent' })
    return await readTopVideo(entry, user.id, deps)
  } catch (error) {
    if (error instanceof YouTubeError) {
      console.error('[leaderboard]', error.message)
      return fail(503, error.kind === 'quota' ? 'youtube_quota' : 'youtube_unavailable', 'YouTube could not be reached just now. Try again later.')
    }
    // Two members proving the same channel at once: the database allows only one.
    if (/23505|duplicate key/i.test(error?.message || '')) return fail(409, 'channel_taken', 'That channel is already linked to another member.')
    throw error
  }
}
