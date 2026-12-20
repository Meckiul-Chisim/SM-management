// Real services for the creator leaderboard. Needs only the database settings; the YouTube
// key is optional, and without it YouTube lookups answer "not set up" instead of failing.

import { createCreatorStore, createYouTubeClient } from './creators.js'
import { fail } from './runtime.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function createCreatorDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  const youtubeKey = clean(source.YOUTUBE_API_KEY)
  return {
    store: createCreatorStore(createRest({ url, serviceKey })),
    youtube: youtubeKey ? createYouTubeClient({ apiKey: youtubeKey }) : null,
    now: () => Date.now(),
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return getUserFromToken({ url, serviceKey, token })
    },
  }
}

export async function serveCreators(request, handler, deps = createCreatorDeps()) {
  if (deps.error) {
    console.error('[creators] not configured:', deps.error)
    return fail(503, 'creators_not_configured', 'The leaderboard is not set up on this server yet.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[creators]', error?.message || error)
    const full = String(error?.message || '').includes('creator_limit_reached')
    return full ? fail(409, 'limit_reached', 'You have reached the creator limit.') : fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
