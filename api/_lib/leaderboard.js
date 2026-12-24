// The members leaderboard endpoints, written as plain functions: (request, deps) -> Response.
//
// Anyone can read the board, no sign-in needed. It only ever returns public fields: a rank,
// a name (the YouTube handle of the channel, or "Creator" plus a short code), the highest views
// and the platform.
//
// Views are READ FROM YOUTUBE, never typed. A member pastes the link of a published video on a
// post; the server asks YouTube for that video's views and its channel handle, and only counts
// the video when that handle matches the YouTube handle the member saved under Brands & profiles.
// (That match is a consistency check, not proof of ownership: only an account connection could
// prove that, and this app does not connect accounts.)

import { createHash } from 'node:crypto'
import { handleKey, publicHandle, youtubeVideoId } from '../../src/utils/youtube.js'
import { fail, json } from './runtime.js'
import { YouTubeError } from './youtube.js'

export const BOARD_SIZE = 50
const RANK_LOOKUP_LIMIT = 1000
export const MAX_VIDEOS = 25
export const REFRESH_COOLDOWN_MS = 2 * 60 * 1000

// The short public code for a member. Must match the SQL in 0009_members_leaderboard.sql.
export const publicCode = (userId) => createHash('sha256').update(String(userId), 'utf8').digest('hex').slice(0, 5).toUpperCase()

// The handle is already cleaned by the database trigger (letters, digits, dot, underscore, dash).
const nameOf = (handle, code) => (handle ? `@${handle}` : `Creator ${code}`)

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createLeaderboardStore(rest) {
  return {
    async top(limit) {
      return (await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.0&order=top_views.desc,updated_at.asc&limit=${limit}&select=public_code,handle,top_views,top_platform`)) || []
    },
    async mine(userId) {
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=public_code,handle,hidden,top_views,top_platform,refreshed_at`)
      return rows?.[0] || null
    },
    async workspaceOf(userId) {
      const rows = await rest.select('workspaces', `user_id=${eq(userId)}&limit=1&select=data`)
      return rows?.[0]?.data || null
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
    }
  }

  // The anonymous board is the same for everyone, so it can be cached briefly.
  return json(200, body, { 'Cache-Control': user ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=300' })
}

// POST: reads the signed-in member's linked YouTube videos from YouTube and updates their place.
// Cheap to call (two YouTube requests), and limited to once every two minutes per member.
export async function handleBoardRefresh(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  if (!deps.youtube) return fail(503, 'youtube_not_configured', 'Views from YouTube are not switched on for this site yet.')

  const entry = await deps.store.mine(user.id)
  if (entry?.refreshed_at && Date.now() - Date.parse(entry.refreshed_at) < REFRESH_COOLDOWN_MS) return json(200, { checked: false, reason: 'recent' })

  const data = await deps.store.workspaceOf(user.id)
  const posts = Array.isArray(data?.posts) ? data.posts : []
  const brands = Array.isArray(data?.brands) ? data.brands : []
  const ids = [...new Set(posts.map((post) => youtubeVideoId(post?.videoUrl)).filter(Boolean))].slice(0, MAX_VIDEOS)
  const saved = new Set(
    brands.flatMap((brand) => (Array.isArray(brand?.accounts) ? brand.accounts : []))
      .filter((account) => account?.platform === 'YouTube' && handleKey(account.handle))
      .map((account) => handleKey(account.handle)),
  )

  const problems = []
  let best = null
  try {
    const videos = await deps.youtube.fetchVideos(ids)
    const handles = await deps.youtube.fetchChannelHandles([...videos.values()].map((video) => video.channelId))
    for (const id of ids) {
      const video = videos.get(id)
      if (!video) { problems.push({ videoId: id, reason: 'not_found' }); continue }
      const channelHandle = handles.get(video.channelId) || ''
      if (!publicHandle(channelHandle)) { problems.push({ videoId: id, reason: 'no_channel_handle' }); continue }
      if (!saved.has(handleKey(channelHandle))) { problems.push({ videoId: id, reason: 'handle_mismatch', channelHandle: publicHandle(channelHandle) }); continue }
      if (!best || video.views > best.views) best = { id, views: video.views, handle: publicHandle(channelHandle) }
    }
  } catch (error) {
    if (error instanceof YouTubeError) {
      console.error('[leaderboard]', error.message)
      return fail(503, error.kind === 'quota' ? 'youtube_quota' : 'youtube_unavailable', 'YouTube could not be reached just now. Try again later.')
    }
    throw error
  }

  await deps.store.saveEntry({
    user_id: user.id,
    public_code: entry?.public_code || publicCode(user.id),
    top_views: best?.views || 0,
    top_platform: best ? 'YouTube' : '',
    handle: best?.handle || '',
    top_video_id: best?.id || '',
    refreshed_at: new Date().toISOString(),
  })
  return json(200, {
    checked: true,
    linked: ids.length,
    savedHandle: saved.size > 0,
    matched: best ? 1 : 0,
    views: best?.views || 0,
    handle: best?.handle || '',
    problems: problems.slice(0, 5),
  })
}
