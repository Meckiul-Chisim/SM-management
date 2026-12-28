// The creator network endpoints, written as plain functions: (request, deps) -> Response.
//
// Members can opt in to a public profile (their verified YouTube channel, a short bio and their top
// views), browse other creators, follow them, and report a profile. Everything is opt-in: nobody
// appears until they switch it on, and only members with a verified channel can switch it on.
// Public fields only: the name, the bio, views, platform and follower counts. Never an email.

import { fail, json, readJson } from './runtime.js'

export const BIO_LIMIT = 160
export const REPORT_LIMIT = 200
export const FOLLOW_LIMIT = 500
export const LIST_SIZE = 50

const eq = (value) => `eq.${encodeURIComponent(value)}`
// Handles may contain "_", which is a wildcard in ILIKE, so it is escaped for an exact match.
const likeExact = (value) => `ilike.${encodeURIComponent(String(value).replace(/[\\%_*]/g, (char) => `\\${char}`))}`
const inList = (ids) => `in.(${ids.map((id) => `"${id}"`).join(',')})`

// Control characters (tabs, new lines and the like) become spaces, then runs of spaces collapse.
const plain = (value) => Array.from(String(value ?? ''), (char) => (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? ' ' : char)).join('').replace(/\s+/g, ' ').trim()

// Plain text only: no control characters and no links (links are the usual spam in a short bio).
export function cleanBio(value) {
  const text = plain(value)
  if (text.length > BIO_LIMIT) return { error: `Keep the bio to ${BIO_LIMIT} characters or fewer.` }
  if (/https?:|www\.|\w\.(com|net|org|io|in|co|app|me|ly)\b/i.test(text)) return { error: 'Links are not allowed in a bio.' }
  return { text }
}

const cleanHandle = (value) => String(value ?? '').trim().replace(/^@+/, '').slice(0, 40)
const cleanReason = (value) => plain(value).slice(0, REPORT_LIMIT)

const card = (row, followers, following) => ({
  handle: row.handle,
  name: `@${row.handle}`,
  bio: row.bio || '',
  views: Number(row.top_views || 0),
  platform: row.top_platform || '',
  followers: followers.get(row.user_id) || 0,
  following: following.has(row.user_id),
})

export function createNetworkStore(rest) {
  const fields = 'user_id,handle,bio,top_views,top_platform'
  const visible = 'profile_public=eq.true&verified_at=not.is.null&hidden=eq.false&handle=neq.'
  return {
    async list(limit) {
      return (await rest.select('leaderboard_entries', `${visible}&order=top_views.desc,updated_at.asc&limit=${limit}&select=${fields}`)) || []
    },
    async byHandle(handle) {
      const rows = await rest.select('leaderboard_entries', `${visible}&handle=${likeExact(handle)}&limit=1&select=${fields}`)
      return rows?.[0] || null
    },
    async byIds(ids) {
      if (!ids.length) return []
      return (await rest.select('leaderboard_entries', `${visible}&user_id=${inList(ids)}&select=${fields}`)) || []
    },
    async mine(userId) {
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=${fields},profile_public,verified_at`)
      return rows?.[0] || null
    },
    async saveProfile(userId, values) {
      await rest.patch('leaderboard_entries', `user_id=${eq(userId)}`, values)
    },
    // How many follow each of these members.
    async followerCounts(ids) {
      if (!ids.length) return new Map()
      const rows = (await rest.select('creator_follows', `followee_id=${inList(ids)}&select=followee_id&limit=20000`)) || []
      const counts = new Map()
      for (const { followee_id: id } of rows) counts.set(id, (counts.get(id) || 0) + 1)
      return counts
    },
    async followingIds(userId) {
      const rows = (await rest.select('creator_follows', `follower_id=${eq(userId)}&select=followee_id&limit=${FOLLOW_LIMIT + 1}`)) || []
      return rows.map((row) => row.followee_id)
    },
    async follow(followerId, followeeId) {
      await rest.upsert('creator_follows', { follower_id: followerId, followee_id: followeeId }, 'follower_id,followee_id')
    },
    async unfollow(followerId, followeeId) {
      await rest.remove('creator_follows', `follower_id=${eq(followerId)}&followee_id=${eq(followeeId)}`)
    },
    async report(row) {
      await rest.upsert('creator_reports', row, 'reporter_id,target_id')
    },
  }
}

async function cards(store, rows, viewerId) {
  const counts = await store.followerCounts(rows.map((row) => row.user_id))
  const following = new Set(viewerId ? await store.followingIds(viewerId) : [])
  return rows.map((row) => card(row, counts, following))
}

// GET /api/network               -> public profiles, most viewed first
// GET /api/network?handle=name   -> one public profile
// GET /api/network?view=following (signed in) -> the profiles the member follows
// GET /api/network?view=me (signed in)        -> the member's own profile settings
export async function handleNetworkRead(request, deps) {
  const url = new URL(request.url)
  const user = request.headers.get('authorization') ? await deps.authenticate(request) : null
  const headers = { 'Cache-Control': user ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=300' }
  const view = url.searchParams.get('view')

  if (view === 'me') {
    if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
    const entry = await deps.store.mine(user.id)
    return json(200, {
      verified: Boolean(entry?.verified_at),
      handle: entry?.handle || '',
      bio: entry?.bio || '',
      public: Boolean(entry?.profile_public),
    }, { 'Cache-Control': 'no-store' })
  }

  if (view === 'following') {
    if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
    const ids = await deps.store.followingIds(user.id)
    const rows = (await deps.store.byIds(ids.slice(0, FOLLOW_LIMIT))).sort((a, b) => Number(b.top_views) - Number(a.top_views))
    return json(200, { creators: await cards(deps.store, rows, user.id) }, { 'Cache-Control': 'no-store' })
  }

  const handle = cleanHandle(url.searchParams.get('handle'))
  if (handle) {
    const row = await deps.store.byHandle(handle)
    if (!row) return fail(404, 'not_found', 'That profile is not available.')
    const [creator] = await cards(deps.store, [row], user?.id)
    return json(200, { creator: { ...creator, isMe: user?.id === row.user_id } }, headers)
  }

  const rows = await deps.store.list(LIST_SIZE)
  return json(200, { creators: await cards(deps.store, rows, user?.id) }, headers)
}

// POST actions (sign-in needed): saveProfile, follow, unfollow, report.
export async function handleNetworkAct(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'saveProfile') {
    const entry = await deps.store.mine(user.id)
    const bio = cleanBio(body.bio)
    if (bio.error) return fail(400, 'bad_bio', bio.error)
    const wantsPublic = body.public === true
    if (wantsPublic && !entry?.verified_at) {
      return fail(400, 'channel_needed', 'Connect your YouTube channel on the Leaderboard first. Only members with a connected channel can have a public profile.')
    }
    if (!entry) return fail(400, 'channel_needed', 'Connect your YouTube channel on the Leaderboard first.')
    await deps.store.saveProfile(user.id, { bio: bio.text, profile_public: wantsPublic })
    return json(200, { saved: true, public: wantsPublic, bio: bio.text })
  }

  if (action === 'follow' || action === 'unfollow' || action === 'report') {
    const target = await deps.store.byHandle(cleanHandle(body.handle))
    if (!target) return fail(404, 'not_found', 'That profile is not available.')
    if (target.user_id === user.id) return fail(400, 'self', 'You cannot do that to your own profile.')

    if (action === 'unfollow') {
      await deps.store.unfollow(user.id, target.user_id)
      return json(200, { following: false })
    }
    if (action === 'follow') {
      const current = await deps.store.followingIds(user.id)
      if (!current.includes(target.user_id) && current.length >= FOLLOW_LIMIT) {
        return fail(400, 'follow_limit', `You can follow up to ${FOLLOW_LIMIT} creators.`)
      }
      await deps.store.follow(user.id, target.user_id)
      return json(200, { following: true })
    }
    await deps.store.report({ reporter_id: user.id, target_id: target.user_id, reason: cleanReason(body.reason) })
    return json(200, { reported: true })
  }

  return fail(400, 'unknown_action', 'That action is not supported.')
}
