// Wires the real services for the connection endpoints. Tests pass fakes in instead.

import { readConnectionsEnv } from './connectionsEnv.js'
import { createConnectionStore } from './connectionsStore.js'
import { createRest, createStore, getUserFromToken } from './supabase.js'
import { fail } from './runtime.js'

export function createConnectionDeps(source = process.env) {
  const env = readConnectionsEnv(source)
  if (!env.ok) return { error: [...env.missing.map((name) => `${name} is missing`), ...env.problems].join('; ') }
  const { config } = env
  const rest = createRest({ url: config.supabaseUrl, serviceKey: config.supabaseServiceKey })
  return {
    config,
    fetchImpl: fetch,
    now: () => Date.now(),
    store: createConnectionStore(rest),
    billingStore: createStore(rest),
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return getUserFromToken({ url: config.supabaseUrl, serviceKey: config.supabaseServiceKey, token })
    },
  }
}

// Runs an endpoint; setup gaps and crashes become clean replies. Details stay in the log.
export async function serveConnections(request, handler, deps) {
  const resolved = deps || createConnectionDeps()
  if (resolved.error) {
    console.error('[connections] not configured:', resolved.error)
    return fail(503, 'connections_not_configured', 'Account connections are not set up on this server yet.')
  }
  try {
    return await handler(request, resolved)
  } catch (error) {
    console.error('[connections]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}
