// Optional YouTube publishing, written as plain functions: (request, deps) -> Response.
//
// This is a SEPARATE connection from the read-only one the Leaderboard uses. A member who only
// wants the Leaderboard never grants upload access. The upload permission (youtube.upload) lets
// TSOMA put a video on the member's own channel and nothing else: it cannot read, change or delete
// existing videos.
//
// How an upload works: the member's saved Google login stays on the server, encrypted. For each
// upload the server hands the browser a short-lived access token, and the browser sends the video
// straight to YouTube, so large files never pass through this server. The server also counts every
// token it hands out, because all uploads share one daily YouTube quota for the whole app.

import { decrypt, encrypt, signState, verifyState } from './crypto.js'
import { allowedOrigin, redirectUriFor, STATE_LIFETIME_MS } from './leaderboard.js'
import { YOUTUBE_UPLOAD_SCOPE, youtubePublish as google } from './providers.js'
import { fail, json, readJson } from './runtime.js'

// One upload costs about 1,600 of the 10,000 units YouTube gives the app each day, so the whole
// app can do about 6. The cap is a little lower to leave room for the Leaderboard's own reads.
export const MEMBER_DAILY_LIMIT = 3
export const APP_DAILY_LIMIT = 5
const DAY_MS = 24 * 60 * 60 * 1000
const PROVIDER = 'youtube_publish'

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createPublishStore(rest) {
  return {
    async login(userId) {
      const rows = await rest.select('platform_connections', `user_id=${eq(userId)}&provider=${eq(PROVIDER)}&limit=1&select=refresh_token_enc,status,scopes,account_name`)
      return rows?.[0] || null
    },
    async saveLogin(row) {
      await rest.upsert('platform_connections', { ...row, provider: PROVIDER }, 'user_id,provider')
    },
    async setLoginStatus(userId, status) {
      await rest.patch('platform_connections', `user_id=${eq(userId)}&provider=${eq(PROVIDER)}`, { status, updated_at: new Date().toISOString() })
    },
    async removeLogin(userId) {
      await rest.remove('platform_connections', `user_id=${eq(userId)}&provider=${eq(PROVIDER)}`)
    },
    // How many upload tokens were handed out since a time: for one member, or for everyone.
    async uploadsSince(sinceIso, userId = null) {
      const who = userId ? `user_id=${eq(userId)}&` : ''
      const rows = await rest.select('youtube_upload_log', `${who}issued_at=gte.${encodeURIComponent(sinceIso)}&select=id&limit=1000`)
      return rows?.length || 0
    },
    async logUpload(userId) {
      await rest.insert('youtube_upload_log', { user_id: userId })
    },
  }
}

// none -> not connected, active -> can upload, needs_reconnect -> Google no longer accepts the login
// (access removed, or Google's 7-day limit while the app is in testing mode).
export function publishState(login) {
  if (!login) return 'none'
  if (login.status === 'needs_reconnect' || !String(login.scopes || '').includes(YOUTUBE_UPLOAD_SCOPE)) return 'needs_reconnect'
  return 'active'
}

// The state value on the way back from Google says which connection it belongs to. Only used to
// choose the right handler: the handler itself verifies the signature.
export function isPublishState(value) {
  try {
    return JSON.parse(Buffer.from(String(value || '').split('.')[0], 'base64url').toString('utf8')).purpose === 'publish'
  } catch {
    return false
  }
}

// GET /api/publish (signed in): the member's publishing connection and how many uploads are left today.
export async function handlePublishRead(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const login = await deps.store.login(user.id)
  const used = await deps.store.uploadsSince(new Date(Date.now() - DAY_MS).toISOString(), user.id)
  return json(200, {
    available: Boolean(deps.connect),
    status: publishState(login),
    accountName: login?.account_name || '',
    uploadsLeftToday: Math.max(0, MEMBER_DAILY_LIMIT - used),
    dailyLimit: MEMBER_DAILY_LIMIT,
  }, { 'Cache-Control': 'no-store' })
}

// POST /api/publish { action: 'start' | 'token' | 'disconnect' } (signed in)
export async function handlePublishAct(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  if (!deps.connect) return fail(503, 'youtube_not_configured', 'YouTube is not set up on this server yet.')
  const { clientId, clientSecret, key } = deps.connect

  if (body.action === 'start') {
    const origin = allowedOrigin(body.origin, deps.connect)
    const state = signState({ uid: user.id, origin, purpose: 'publish', exp: Date.now() + STATE_LIFETIME_MS }, key)
    return json(200, { url: google.authUrl({ clientId, redirectUri: redirectUriFor(origin), state }) })
  }

  if (body.action === 'token') {
    const login = await deps.store.login(user.id)
    if (!login) return fail(404, 'not_connected', 'Connect YouTube for publishing in Settings first.')
    if (publishState(login) !== 'active') return fail(409, 'needs_reconnect', 'Google no longer allows publishing. Connect YouTube again in Settings.')

    const since = new Date(Date.now() - DAY_MS).toISOString()
    if ((await deps.store.uploadsSince(since, user.id)) >= MEMBER_DAILY_LIMIT) {
      return fail(429, 'member_limit', `You have used your ${MEMBER_DAILY_LIMIT} uploads for today. Try again tomorrow.`)
    }
    if ((await deps.store.uploadsSince(since)) >= APP_DAILY_LIMIT) {
      return fail(429, 'app_limit', 'TSOMA has reached its daily YouTube upload allowance. Try again tomorrow.')
    }

    const result = await google.refresh({ refreshToken: decrypt(login.refresh_token_enc, key), clientId, clientSecret }, deps.fetchImpl)
    if (result.error === 'revoked') {
      await deps.store.setLoginStatus(user.id, 'needs_reconnect')
      return fail(409, 'needs_reconnect', 'Google no longer allows publishing. Connect YouTube again in Settings.')
    }
    if (result.error) return fail(502, 'youtube_unavailable', 'Google did not respond. Try again in a moment.')
    await deps.store.logUpload(user.id)
    return json(200, { accessToken: result.accessToken })
  }

  if (body.action === 'disconnect') {
    const login = await deps.store.login(user.id)
    // Tell Google too, so the saved login stops working everywhere.
    if (login) await google.revoke({ refreshToken: decrypt(login.refresh_token_enc, key) }, deps.fetchImpl).catch(() => {})
    await deps.store.removeLogin(user.id)
    return json(200, { disconnected: true })
  }

  return fail(400, 'unknown_action', 'That action is not supported.')
}

// GET /api/oauth-callback?code=...&state=...  for the publishing connection (see api/oauth-callback.js).
export async function handlePublishCallback(request, deps) {
  const url = new URL(request.url)
  const fallback = deps.connect?.siteOrigin || ''
  const back = (origin, query) => new Response(null, { status: 302, headers: { Location: `${origin}/settings?${query}`, 'Cache-Control': 'no-store' } })
  if (!deps.connect) return back(fallback, 'connect_error=unavailable')

  const state = verifyState(url.searchParams.get('state'), deps.connect.key, Date.now())
  if (!state || state.purpose !== 'publish') return back(fallback, 'connect_error=expired')
  const origin = allowedOrigin(state.origin, deps.connect)
  if (url.searchParams.get('error')) return back(origin, 'connect_error=denied')
  const authCode = url.searchParams.get('code')
  if (!authCode) return back(origin, 'connect_error=failed')

  const { clientId, clientSecret, key } = deps.connect
  const result = await google.exchangeCode({ code: authCode, clientId, clientSecret, redirectUri: redirectUriFor(origin) }, deps.fetchImpl)
  if (result.error) return back(origin, `connect_error=${result.error}`)

  // Google only sends a refresh token on a first approval; keep the old one if this has none.
  const existing = await deps.store.login(state.uid)
  const encrypted = result.refreshToken ? encrypt(result.refreshToken, key) : existing?.refresh_token_enc
  if (!encrypted) return back(origin, 'connect_error=no_refresh_token')

  await deps.store.saveLogin({
    user_id: state.uid,
    account_id: result.accountId,
    account_name: result.accountName,
    scopes: result.scopes,
    refresh_token_enc: encrypted,
    status: 'active',
    updated_at: new Date().toISOString(),
  })
  return back(origin, 'connected=youtube_publish')
}
