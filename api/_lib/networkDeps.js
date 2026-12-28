// Real services for the creator network. Needs only the database settings.

import { createNetworkStore } from './network.js'
import { fail } from './runtime.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function createNetworkDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  return {
    store: createNetworkStore(createRest({ url, serviceKey })),
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return token ? getUserFromToken({ url, serviceKey, token }) : null
    },
  }
}

export async function serveNetwork(request, handler, deps = createNetworkDeps()) {
  if (deps.error) {
    console.error('[network] not configured:', deps.error)
    return fail(503, 'network_not_configured', 'The creator network is not set up on this server yet.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[network]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
