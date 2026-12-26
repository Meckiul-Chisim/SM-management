// Real services for the members leaderboard. Needs only the database settings.

import { createLeaderboardStore } from './leaderboard.js'
import { fail } from './runtime.js'
import { channelByHandle, channelById, fetchViews, uploadIds } from './youtube.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function createLeaderboardDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  const key = clean(source.YOUTUBE_API_KEY)
  return {
    store: createLeaderboardStore(createRest({ url, serviceKey })),
    // Off until a YouTube API key is added to the server settings.
    youtube: key
      ? {
          channelByHandle: (handle) => channelByHandle(handle, { key }),
          channelById: (id) => channelById(id, { key }),
          uploadIds: (playlist) => uploadIds(playlist, { key }),
          fetchViews: (ids) => fetchViews(ids, { key }),
        }
      : null,
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return token ? getUserFromToken({ url, serviceKey, token }) : null
    },
  }
}

export async function serveLeaderboard(request, handler, deps = createLeaderboardDeps()) {
  if (deps.error) {
    console.error('[leaderboard] not configured:', deps.error)
    return fail(503, 'leaderboard_not_configured', 'The leaderboard is not set up on this server yet.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[leaderboard]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
