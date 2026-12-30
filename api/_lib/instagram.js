// Optional Instagram publishing (Reels), written as plain functions: (request, deps) -> Response.
//
// A member connects an Instagram Professional (Business or Creator) account. TSOMA asks Instagram only
// for permission to read the account's name and to publish. The saved login stays on the server,
// encrypted; the browser never sees it.
//
// How a Reel is published (Instagram fetches the video itself, from a temporary link):
//   1. publish  -> TSOMA gives Instagram the video link and caption; Instagram starts processing.
//   2. status   -> the browser asks every few seconds whether processing has finished.
//   3. finish   -> TSOMA tells Instagram to publish the processed video.
// Each step is a short request, so nothing waits on a long video job.

import { decrypt, encrypt, signState, verifyState } from './crypto.js'
import { allowedOrigin, redirectUriFor, STATE_LIFETIME_MS } from './leaderboard.js'
import { fail, json, readJson } from './runtime.js'

export const INSTAGRAM_SCOPES = ['instagram_business_basic', 'instagram_business_content_publish']
export const MEMBER_DAILY_LIMIT = 5
export const CAPTION_MAX = 2200
const DAY_MS = 24 * 60 * 60 * 1000
const RENEW_WHEN_LEFT_MS = 30 * DAY_MS // a login lasts 60 days; renewing needs it to be at least a day old
const PROVIDER = 'instagram'
const GRAPH = 'https://graph.instagram.com/v25.0'
const PROFESSIONAL = ['BUSINESS', 'MEDIA_CREATOR']

const eq = (value) => `eq.${encodeURIComponent(value)}`
const query = (fields) => new URLSearchParams(fields).toString()

export function createInstagramStore(rest) {
  return {
    async login(userId) {
      const rows = await rest.select('platform_connections', `user_id=${eq(userId)}&provider=${eq(PROVIDER)}&limit=1&select=refresh_token_enc,status,scopes,account_id,account_name,expires_at`)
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
    async postsSince(sinceIso, userId) {
      const rows = await rest.select('instagram_publish_log', `user_id=${eq(userId)}&issued_at=gte.${encodeURIComponent(sinceIso)}&select=id&limit=1000`)
      return rows?.length || 0
    },
    async logPost(userId) {
      await rest.insert('instagram_publish_log', { user_id: userId })
    },
  }
}

// ---- Instagram's own servers ----

const instagram = {
  authUrl({ appId, redirectUri, state }) {
    const url = new URL('https://www.instagram.com/oauth/authorize')
    url.search = new URLSearchParams({ client_id: appId, redirect_uri: redirectUri, response_type: 'code', scope: INSTAGRAM_SCOPES.join(','), state }).toString()
    return url.toString()
  },

  // One-time code -> short-lived login -> 60-day login. Refuses a personal account or a missing permission.
  async exchangeCode({ code, appId, appSecret, redirectUri }, fetchImpl) {
    const short = await fetchImpl('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: query({ client_id: appId, client_secret: appSecret, grant_type: 'authorization_code', redirect_uri: redirectUri, code }),
    })
    const shortBody = await short.json().catch(() => ({}))
    const first = Array.isArray(shortBody.data) ? shortBody.data[0] : shortBody // the response shape has varied
    if (!short.ok || !first?.access_token) return { error: 'exchange_failed' }
    const granted = String(first.permissions || '').split(/[,\s]+/)
    if (!INSTAGRAM_SCOPES.every((scope) => granted.includes(scope))) return { error: 'missing_permission' }

    const long = await fetchImpl(`https://graph.instagram.com/access_token?${query({ grant_type: 'ig_exchange_token', client_secret: appSecret, access_token: first.access_token })}`)
    const longBody = await long.json().catch(() => ({}))
    if (!long.ok || !longBody.access_token) return { error: 'exchange_failed' }

    const me = await fetchImpl(`${GRAPH}/me?${query({ fields: 'user_id,username,account_type', access_token: longBody.access_token })}`)
    const profile = await me.json().catch(() => ({}))
    if (!me.ok) return { error: 'exchange_failed' }
    if (!PROFESSIONAL.includes(profile.account_type)) return { error: 'not_professional' }
    return {
      token: longBody.access_token,
      expiresAt: new Date(Date.now() + Number(longBody.expires_in || 60 * 24 * 3600) * 1000).toISOString(),
      scopes: granted.join(' '),
      accountId: String(profile.user_id || first.user_id || ''),
      accountName: `@${String(profile.username || 'instagram').slice(0, 100)}`,
    }
  },

  // Renews a login for another 60 days. Returns { error: 'revoked' } when Instagram no longer accepts it.
  async renew({ token }, fetchImpl) {
    const response = await fetchImpl(`https://graph.instagram.com/refresh_access_token?${query({ grant_type: 'ig_refresh_token', access_token: token })}`)
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.access_token) return { token: body.access_token, expiresAt: new Date(Date.now() + Number(body.expires_in || 60 * 24 * 3600) * 1000).toISOString() }
    return { error: response.status === 400 || response.status === 401 ? 'revoked' : 'refresh_failed' }
  },

  // Calls the publishing endpoints. Returns { body } or { error: message } with Instagram's own wording.
  async call(method, path, fields, fetchImpl) {
    const response = await fetchImpl(method === 'GET' ? `${GRAPH}${path}?${query(fields)}` : `${GRAPH}${path}`, method === 'GET' ? undefined : {
      method,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: query(fields),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) return { error: String(body?.error?.error_user_msg || body?.error?.message || 'Instagram refused the request.').slice(0, 300), status: response.status, code: body?.error?.code }
    return { body }
  },
}

// ---- state ----

// none -> not connected, active -> can post, needs_reconnect -> Instagram no longer accepts the login.
export function instagramState(login) {
  if (!login) return 'none'
  if (login.status === 'needs_reconnect') return 'needs_reconnect'
  if (login.expires_at && Date.parse(login.expires_at) <= Date.now()) return 'needs_reconnect'
  if (!INSTAGRAM_SCOPES.every((scope) => String(login.scopes || '').split(/[,\s]+/).includes(scope))) return 'needs_reconnect'
  return 'active'
}

// Which connection a signed state belongs to ('publish' for YouTube, 'instagram'), or '' if unreadable.
// Only used to pick the right handler: the handler itself verifies the signature.
export function statePurpose(value) {
  try {
    return String(JSON.parse(Buffer.from(String(value || '').split('.')[0], 'base64url').toString('utf8')).purpose || '')
  } catch {
    return ''
  }
}

// The saved login, renewed when it is getting old. Returns { token } or { error }.
async function usableToken(userId, login, deps) {
  const { key, appSecret } = deps.instagramConnect
  let token = decrypt(login.refresh_token_enc, key)
  if (login.expires_at && Date.parse(login.expires_at) - Date.now() < RENEW_WHEN_LEFT_MS) {
    const renewed = await instagram.renew({ token, appSecret }, deps.fetchImpl)
    if (renewed.error === 'revoked') {
      await deps.igStore.setLoginStatus(userId, 'needs_reconnect')
      return { error: 'needs_reconnect' }
    }
    // A failed renewal is not fatal while the current login still works.
    if (renewed.token) {
      token = renewed.token
      await deps.igStore.saveLogin({ user_id: userId, account_id: login.account_id, account_name: login.account_name, scopes: login.scopes, refresh_token_enc: encrypt(token, key), expires_at: renewed.expiresAt, status: 'active', updated_at: new Date().toISOString() })
    }
  }
  return { token }
}

// The video link must be a temporary link from this app's own private storage, so a member cannot
// make Instagram fetch some other address through us.
export function isOwnStorageLink(value, supabaseOrigin) {
  try {
    const url = new URL(value)
    return Boolean(supabaseOrigin) && url.origin === supabaseOrigin && url.pathname.startsWith('/storage/v1/object/sign/media/') && url.searchParams.has('token')
  } catch {
    return false
  }
}

const NOT_SET_UP = () => fail(503, 'instagram_not_configured', 'Instagram publishing is not set up on this server yet.')

// GET /api/publish?platform=instagram (signed in)
export async function handleInstagramRead(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const login = await deps.igStore.login(user.id)
  const used = await deps.igStore.postsSince(new Date(Date.now() - DAY_MS).toISOString(), user.id)
  return json(200, {
    available: Boolean(deps.instagramConnect),
    status: instagramState(login),
    accountName: login?.account_name || '',
    postsLeftToday: Math.max(0, MEMBER_DAILY_LIMIT - used),
    dailyLimit: MEMBER_DAILY_LIMIT,
  }, { 'Cache-Control': 'no-store' })
}

// POST /api/publish { platform: 'instagram', action: 'start' | 'publish' | 'status' | 'finish' | 'disconnect' }
export async function handleInstagramAct(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  if (!deps.instagramConnect) return NOT_SET_UP()
  const { appId, key } = deps.instagramConnect

  if (body.action === 'start') {
    const origin = allowedOrigin(body.origin, deps.instagramConnect)
    const state = signState({ uid: user.id, origin, purpose: 'instagram', exp: Date.now() + STATE_LIFETIME_MS }, key)
    return json(200, { url: instagram.authUrl({ appId, redirectUri: redirectUriFor(origin), state }) })
  }

  if (body.action === 'disconnect') {
    // Instagram has no "revoke" call for this kind of login, so the saved login is deleted here and
    // the member can also remove TSOMA under Instagram > Settings > Apps and websites.
    await deps.igStore.removeLogin(user.id)
    return json(200, { disconnected: true })
  }

  const login = await deps.igStore.login(user.id)
  if (!login) return fail(404, 'not_connected', 'Connect Instagram in Settings first.')
  if (instagramState(login) !== 'active') return fail(409, 'needs_reconnect', 'Instagram no longer allows posting from this account. Connect it again in Settings.')

  if (body.action === 'publish') {
    const caption = String(body.caption || '').slice(0, CAPTION_MAX)
    if (!isOwnStorageLink(String(body.videoUrl || ''), deps.supabaseOrigin)) return fail(400, 'bad_video', 'The video could not be prepared. Open the post and attach the video again.')
    const since = new Date(Date.now() - DAY_MS).toISOString()
    if ((await deps.igStore.postsSince(since, user.id)) >= MEMBER_DAILY_LIMIT) return fail(429, 'member_limit', `You have used your ${MEMBER_DAILY_LIMIT} Instagram posts for today. Try again tomorrow.`)

    const usable = await usableToken(user.id, login, deps)
    if (usable.error) return fail(409, 'needs_reconnect', 'Instagram no longer allows posting from this account. Connect it again in Settings.')
    const created = await instagram.call('POST', `/${encodeURIComponent(login.account_id)}/media`, { media_type: 'REELS', video_url: body.videoUrl, caption, access_token: usable.token }, deps.fetchImpl)
    if (created.error) return fail(created.status === 401 || created.code === 190 ? 409 : 502, created.status === 401 || created.code === 190 ? 'needs_reconnect' : 'instagram_refused', created.error)
    await deps.igStore.logPost(user.id)
    return json(200, { containerId: String(created.body.id) })
  }

  if (body.action === 'status' || body.action === 'finish') {
    const containerId = String(body.containerId || '')
    if (!/^\d{5,30}$/.test(containerId)) return fail(400, 'bad_request', 'The request was not valid.')
    const usable = await usableToken(user.id, login, deps)
    if (usable.error) return fail(409, 'needs_reconnect', 'Instagram no longer allows posting from this account. Connect it again in Settings.')

    if (body.action === 'status') {
      const checked = await instagram.call('GET', `/${containerId}`, { fields: 'status_code,status', access_token: usable.token }, deps.fetchImpl)
      if (checked.error) return fail(502, 'instagram_unavailable', 'Instagram did not respond. Try again in a moment.')
      return json(200, { state: String(checked.body.status_code || 'IN_PROGRESS'), detail: String(checked.body.status || '').slice(0, 300) })
    }

    const published = await instagram.call('POST', `/${encodeURIComponent(login.account_id)}/media_publish`, { creation_id: containerId, access_token: usable.token }, deps.fetchImpl)
    if (published.error) return fail(502, 'instagram_refused', published.error)
    const mediaId = String(published.body.id)
    const link = await instagram.call('GET', `/${encodeURIComponent(mediaId)}`, { fields: 'permalink', access_token: usable.token }, deps.fetchImpl)
    return json(200, { mediaId, url: link.body?.permalink || '' })
  }

  return fail(400, 'unknown_action', 'That action is not supported.')
}

// GET /api/oauth-callback?code=...&state=...  for the Instagram connection (see api/oauth-callback.js).
export async function handleInstagramCallback(request, deps) {
  const url = new URL(request.url)
  const fallback = deps.instagramConnect?.siteOrigin || ''
  // ?platform=instagram tells Settings which card the result belongs to.
  const back = (origin, result) => new Response(null, { status: 302, headers: { Location: `${origin}/settings?${result}&platform=instagram`, 'Cache-Control': 'no-store' } })
  if (!deps.instagramConnect) return back(fallback, 'connect_error=unavailable')

  const state = verifyState(url.searchParams.get('state'), deps.instagramConnect.key, Date.now())
  if (!state || state.purpose !== 'instagram') return back(fallback, 'connect_error=expired')
  const origin = allowedOrigin(state.origin, deps.instagramConnect)
  if (url.searchParams.get('error')) return back(origin, 'connect_error=denied')
  const code = url.searchParams.get('code')?.replace(/#_$/, '')
  if (!code) return back(origin, 'connect_error=failed')

  const { appId, appSecret, key } = deps.instagramConnect
  const result = await instagram.exchangeCode({ code, appId, appSecret, redirectUri: redirectUriFor(origin) }, deps.fetchImpl)
  if (result.error) return back(origin, `connect_error=${result.error}`)

  await deps.igStore.saveLogin({
    user_id: state.uid,
    account_id: result.accountId,
    account_name: result.accountName,
    scopes: result.scopes,
    refresh_token_enc: encrypt(result.token, key),
    expires_at: result.expiresAt,
    status: 'active',
    updated_at: new Date().toISOString(),
  })
  return back(origin, 'connected=instagram')
}
