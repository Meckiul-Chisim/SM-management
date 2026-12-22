// The members leaderboard endpoints, written as plain functions: (request, deps) -> Response.
//
// Anyone can read the board, no sign-in needed. It only ever returns public fields: a rank,
// a name (the member's saved profile handle, or "Creator" plus a short code), the highest
// views and the platform. Views are typed in by members on their posts and are NOT verified.
// Nobody types a name for the board: the handle comes from the profile they saved under Brands.

import { createHash } from 'node:crypto'
import { json } from './runtime.js'

export const BOARD_SIZE = 50
const RANK_LOOKUP_LIMIT = 1000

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
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=public_code,handle,hidden,top_views,top_platform`)
      return rows?.[0] || null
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
