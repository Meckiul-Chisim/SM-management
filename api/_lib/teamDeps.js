// Real services for the team endpoints. Needs only the database settings.

import { createTeamStore } from './teams.js'
import { fail } from './runtime.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

// Keep in step with team_seat_limit() in migration 0010 (a test checks this).
export const seatLimit = (plan) => (plan === 'business' ? 5 : plan === 'agency' ? 15 : 0)

export function createTeamDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  return {
    store: createTeamStore(createRest({ url, serviceKey })),
    seatLimit,
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return token ? getUserFromToken({ url, serviceKey, token }) : null
    },
  }
}

export async function serveTeams(request, handler, deps = createTeamDeps()) {
  if (deps.error) {
    console.error('[teams] not configured:', deps.error)
    return fail(503, 'teams_not_configured', 'Team workspaces are not set up on this server yet.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[teams]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
