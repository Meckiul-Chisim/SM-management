// Real services for YouTube publishing. Needs the database settings; the Google app credentials
// are checked per request so the rest of the app never depends on them.

import { parseKey } from './crypto.js'
import { readConnectConfig } from './leaderboardDeps.js'
import { SITE_URL } from '../../src/config/downloads.js'
import { createInstagramStore } from './instagram.js'
import { createPublishStore } from './publish.js'
import { fail } from './runtime.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

// The Instagram app (from the Meta developer dashboard). Without these the Instagram endpoints answer
// "not set up" and everything else keeps working.
export function readInstagramConfig(source = process.env) {
  const appId = clean(source.INSTAGRAM_APP_ID)
  const appSecret = clean(source.INSTAGRAM_APP_SECRET)
  const key = parseKey(clean(source.CONNECTIONS_ENCRYPTION_KEY))
  const originOf = (value) => { try { return new URL(value).origin } catch { return '' } }
  return appId && appSecret && key ? { appId, appSecret, key, appOrigin: originOf(clean(source.APP_URL)), siteOrigin: SITE_URL } : null
}

export function createPublishDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  const rest = createRest({ url, serviceKey })
  return {
    store: createPublishStore(rest),
    igStore: createInstagramStore(rest),
    connect: readConnectConfig(source),
    instagramConnect: readInstagramConfig(source),
    supabaseOrigin: new URL(url).origin,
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
