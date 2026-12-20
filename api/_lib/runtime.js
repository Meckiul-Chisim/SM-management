// Shared plumbing for the billing endpoints: JSON responses, sign-in checks, and the real
// services (Dodo, Supabase) wired from environment variables. Tests pass fakes in instead.

import DodoPayments from 'dodopayments'
import { describeEnvProblems, readEnv } from './env.js'
import { createRest, createStore, getUserFromToken } from './supabase.js'

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })

// Answers the browser's permission check before a cross-origin call. The allowed origin and
// headers are set in vercel.json; the Android app is the only cross-origin caller.
export const preflight = () => new Response(null, { status: 204 })

export const fail = (status, code, message) => json(status, { error: { code, message } })

export async function readJson(request) {
  try {
    const body = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  } catch {
    return null
  }
}

// Builds the real dependencies from the environment. Returns { error } when setup is
// incomplete, so an endpoint can answer with a clear message instead of crashing.
export function createDeps(source = process.env) {
  const env = readEnv(source)
  if (!env.ok) return { error: describeEnvProblems(env), env }
  const { config } = env
  const dodo = new DodoPayments({ bearerToken: config.apiKey, webhookKey: config.webhookKey, environment: config.dodoEnvironment })
  const rest = createRest({ url: config.supabaseUrl, serviceKey: config.supabaseServiceKey })
  return {
    env,
    config,
    dodo,
    store: createStore(rest),
    authenticate: (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return getUserFromToken({ url: config.supabaseUrl, serviceKey: config.supabaseServiceKey, token })
    },
  }
}

// Runs an endpoint with real dependencies, turning setup gaps and crashes into clean replies.
export async function serve(request, handler, deps) {
  const resolved = deps || createDeps()
  if (resolved.error) {
    console.error('[billing] not configured:', resolved.error)
    return fail(503, 'billing_not_configured', 'Billing is not set up on this server yet.')
  }
  try {
    return await handler(request, resolved)
  } catch (error) {
    // Details stay in the server log; the person only sees a generic message.
    console.error('[billing]', error?.message || error)
    return fail(500, 'server_error', 'Something went wrong. Please try again.')
  }
}

// Every account-specific endpoint starts here: no valid sign-in, no answer.
export async function requireUser(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return { response: fail(401, 'not_signed_in', 'Sign in to continue.') }
  return { user }
}
