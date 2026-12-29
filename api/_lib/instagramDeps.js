import { SITE_URL } from '../../src/config/downloads.js'
import { parseKey } from './crypto.js'
import { createRest, getUserFromToken } from './supabase.js'
import { createInstagramStore } from './instagram.js'
import { fail } from './runtime.js'

const clean = (value) => typeof value === 'string' ? value.trim() : ''

export function createInstagramDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'Supabase server credentials are missing.' }
  const appId = clean(source.META_APP_ID)
  const appSecret = clean(source.META_APP_SECRET)
  const key = parseKey(clean(source.CONNECTIONS_ENCRYPTION_KEY))
  const graphVersion = clean(source.META_GRAPH_API_VERSION) || 'v27.0'
  const config = appId && appSecret && key && graphVersion ? {
    appId, appSecret, key, graphVersion,
    siteOrigin: SITE_URL,
    redirectUri: `${SITE_URL}/api/instagram-callback`,
  } : null
  return {
    config,
    store: createInstagramStore(createRest({ url, serviceKey })),
    fetchImpl: fetch,
    authenticate: async (request) => {
      const header = request.headers.get('authorization') || ''
      const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
      return token ? getUserFromToken({ url, serviceKey, token }) : null
    },
  }
}

export async function serveInstagram(request, handler, deps = createInstagramDeps()) {
  if (deps.error) return fail(503, 'instagram_server_not_configured', 'Instagram publishing is not set up on this server.')
  if (!deps.config && request.method !== 'GET') {
    // GET is used by the OAuth callback, whose state cannot be verified without config either.
    return fail(503, 'instagram_not_configured', 'Add the Meta app credentials and graph API version to enable Instagram publishing.')
  }
  try {
    return await handler(request, deps)
  } catch (error) {
    console.error('[instagram]', error?.message || error)
    return fail(500, 'instagram_server_error', 'Instagram could not complete that request. Please try again.')
  }
}
