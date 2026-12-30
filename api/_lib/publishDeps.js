// Real services for YouTube publishing. Needs the database settings; the Google app credentials
// are checked per request so the rest of the app never depends on them.

import { readConnectConfig } from './leaderboardDeps.js'
import { createPublishStore } from './publish.js'
import { fail } from './runtime.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function createPublishDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  return {
    store: createPublishStore(createRest({ url, serviceKey })),
    connect: readConnectConfig(source),
    fetchImpl: fetch,
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return token ? getUserFromToken({ url, serviceKey, token }) : null
    },
  }
}

export async function servePublish(request, handler, deps = createPublishDeps()) {
  if (deps.error) {
    console.error('[publish] not configured:', deps.error)
    return fail(503, 'publish_not_configured', 'Publishing is not set up on this server yet.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[publish]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
