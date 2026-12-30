// Real services for the members leaderboard. Needs only the database settings.

import { createLeaderboardStore } from './leaderboard.js'
import { fail } from './runtime.js'
import { SITE_URL } from '../../src/config/downloads.js'
import { parseKey } from './crypto.js'
import { fetchViews, myChannel, uploadIds } from './youtube.js'
import { createRest, getUserFromToken } from './supabase.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

// Connecting YouTube needs the Google app credentials and the encryption key for saved logins.
// Without them the endpoints answer "not switched on" and the rest of the app still works.
// Shared by the Leaderboard and by publishing, which use the same Google app.
export function readConnectConfig(source = process.env) {
  const clientId = clean(source.GOOGLE_CLIENT_ID) || clean(source.VITE_GOOGLE_CLIENT_ID)
  // Variable names are case-sensitive, so a secret saved as "Google_Client_secret" is accepted too.
  const secretName = Object.keys(source).find((name) => name.toUpperCase() === 'GOOGLE_CLIENT_SECRET') || ''
  const clientSecret = clean(source.GOOGLE_CLIENT_SECRET) || clean(source[secretName])
  const encryptionKey = parseKey(clean(source.CONNECTIONS_ENCRYPTION_KEY))
  const originOf = (value) => { try { return new URL(value).origin } catch { return '' } }
  return clientId && clientSecret && encryptionKey
    ? { clientId, clientSecret, key: encryptionKey, appOrigin: originOf(clean(source.APP_URL)), siteOrigin: SITE_URL }
    : null
}

export function createLeaderboardDeps(source = process.env) {
  const url = clean(source.SUPABASE_URL).replace(/\/+$/, '')
  const serviceKey = clean(source.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !serviceKey) return { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' }
  const connect = readConnectConfig(source)
  return {
    store: createLeaderboardStore(createRest({ url, serviceKey })),
    connect,
    fetchImpl: fetch,
    youtube: {
      myChannel: (token) => myChannel({ token }),
      uploadIds: (playlist, token) => uploadIds(playlist, { token }),
      fetchViews: (ids, token) => fetchViews(ids, { token }),
    },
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
