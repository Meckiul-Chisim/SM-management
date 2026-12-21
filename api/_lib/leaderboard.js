// The members leaderboard endpoints, written as plain functions: (request, deps) -> Response.
//
// Anyone can read the board, no sign-in needed. It only ever returns public fields: a rank,
// a display name (or "Creator" plus a short code), the highest views and the platform.
// Views are typed in by members on their posts and are NOT verified.

import { createHash } from 'node:crypto'
import { fail, json, readJson } from './runtime.js'

export const BOARD_SIZE = 50
export const NAME_MAX = 40
const RANK_LOOKUP_LIMIT = 1000

// The short public code for a member. Must match the SQL in 0009_members_leaderboard.sql.
export const publicCode = (userId) => createHash('sha256').update(String(userId), 'utf8').digest('hex').slice(0, 5).toUpperCase()

const nameOf = (displayName, code) => (displayName ? displayName : `Creator ${code}`)

// A public name must not hold contact details or links. Returns an error message, or ''.
export function nameProblem(raw) {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name) return ''
  if (name.length < 2 || name.length > NAME_MAX) return `Use between 2 and ${NAME_MAX} characters.`
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'Remove special characters from the name.'
  if (/@|https?:|www\.|\.[a-z]{2,}(\/|\b)/i.test(name)) return 'A public name cannot contain an email, link or website.'
  return ''
}

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createLeaderboardStore(rest) {
  return {
    async top(limit) {
      return (await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.0&order=top_views.desc,updated_at.asc&limit=${limit}&select=public_code,display_name,top_views,top_platform`)) || []
    },
    async mine(userId) {
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=public_code,display_name,hidden,top_views,top_platform`)
      return rows?.[0] || null
    },
    async countAbove(views) {
      const rows = await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.${views}&select=user_id&limit=${RANK_LOOKUP_LIMIT}`)
      return rows?.length || 0
    },
    async saveSettings(userId, { displayName, hidden }) {
      await rest.upsert('leaderboard_entries', { user_id: userId, public_code: publicCode(userId), display_name: displayName, hidden, updated_at: new Date().toISOString() }, 'user_id')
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
    name: nameOf(row.display_name, row.public_code),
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
      displayName: entry?.display_name || '',
      hidden: Boolean(entry?.hidden),
      views,
      platform: entry?.top_platform || '',
      rank: visible && above < RANK_LOOKUP_LIMIT ? above + 1 : null,
    }
  }

  // The anonymous board is the same for everyone, so it can be cached briefly.
  return json(200, body, { 'Cache-Control': user ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=300' })
}

// POST { displayName, hidden }: the signed-in member's own listing settings.
export async function handleBoardChange(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'Send a JSON body.')

  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  const problem = nameProblem(displayName)
  if (problem) return fail(400, 'bad_name', problem)
  if (typeof body.hidden !== 'boolean') return fail(400, 'bad_request', 'Choose whether to show or hide your listing.')

  await deps.store.saveSettings(user.id, { displayName, hidden: body.hidden })
  return json(200, { saved: true }, { 'Cache-Control': 'no-store' })
}
