// The members leaderboard endpoints, written as plain functions: (request, deps) -> Response.
//
// Anyone can read the board, no sign-in needed. It only ever returns public fields: a rank,
// a name (the YouTube handle of the channel, or "Creator" plus a short code), the highest views
// and the platform.
//
// Views are READ FROM YOUTUBE, never typed. A member connects their Google account once with
// READ-ONLY YouTube access (Connect YouTube). The server keeps the login encrypted, finds the
// member's own channel, reads its most viewed recent video, and puts that on the board. Because
// the channel comes from the account that signed in, nobody can claim a channel that is not theirs.

import { createHash } from 'node:crypto'
import { decrypt, encrypt, signState, verifyState } from './crypto.js'
import { YOUTUBE_READ_SCOPE as READ_SCOPE, youtube as google } from './providers.js'
import { publicHandle } from '../../src/utils/youtube.js'
import { fail, json, readJson } from './runtime.js'
import { YouTubeError } from './youtube.js'

export const BOARD_SIZE = 50
const RANK_LOOKUP_LIMIT = 1000
export const REFRESH_COOLDOWN_MS = 2 * 60 * 1000
export const STATE_LIFETIME_MS = 10 * 60 * 1000

// The short public code for a member. Must match the SQL in 0009_members_leaderboard.sql.
export const publicCode = (userId) => createHash('sha256').update(String(userId), 'utf8').digest('hex').slice(0, 5).toUpperCase()

// The handle is already cleaned by the database trigger (letters, digits, dot, underscore, dash).
const nameOf = (handle, code) => (handle ? `@${handle}` : `Creator ${code}`)

// Where the member is in the connection, for their own screen only.
//   none -> never connected, connected -> reading views, needs_reconnect -> Google no longer
//   accepts the saved login (access removed, or Google's 7-day limit while the app is in testing).
export function channelState(entry, login) {
  if (!login) return { status: 'none' }
  const readable = String(login.scopes || '').includes(READ_SCOPE)
  if (login.status === 'needs_reconnect' || !readable) return { status: 'needs_reconnect', handle: entry?.handle || '' }
  return { status: 'connected', handle: entry?.handle || '' }
}

const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createLeaderboardStore(rest) {
  return {
    async top(limit) {
      return (await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.0&order=top_views.desc,updated_at.asc&limit=${limit}&select=public_code,handle,top_views,top_platform`)) || []
    },
    async mine(userId) {
      const rows = await rest.select('leaderboard_entries', `user_id=${eq(userId)}&limit=1&select=public_code,handle,hidden,top_views,top_platform,refreshed_at,channel_id,verified_at`)
      return rows?.[0] || null
    },
    // Who already has this channel on the board, if anyone (one member per channel).
    async channelOwner(channelId) {
      const rows = await rest.select('leaderboard_entries', `channel_id=${eq(channelId)}&verified_at=not.is.null&limit=1&select=user_id`)
      return rows?.[0]?.user_id || null
    },
    // The saved Google login. `login` includes the encrypted token and must never leave the server.
    async login(userId) {
      const rows = await rest.select('platform_connections', `user_id=${eq(userId)}&provider=eq.youtube&limit=1&select=refresh_token_enc,status,scopes,account_name`)
      return rows?.[0] || null
    },
    async saveLogin(row) {
      await rest.upsert('platform_connections', row, 'user_id,provider')
    },
    async setLoginStatus(userId, status) {
      await rest.patch('platform_connections', `user_id=${eq(userId)}&provider=eq.youtube`, { status, updated_at: new Date().toISOString() })
    },
    async removeLogin(userId) {
      await rest.remove('platform_connections', `user_id=${eq(userId)}&provider=eq.youtube`)
    },
    async saveEntry(row) {
      await rest.upsert('leaderboard_entries', row, 'user_id')
    },
    async countAbove(views) {
      const rows = await rest.select('leaderboard_entries', `hidden=eq.false&top_views=gt.${views}&select=user_id&limit=${RANK_LOOKUP_LIMIT}`)
      return rows?.length || 0
    },
  }
}

// GET: the public board, plus the caller's own listing when they send a sign-in token.
export async function handleBoardRead(request, deps) {
  const user = request.headers.get('authorization') ? await deps.authenticate(request) : null
  const rows = await deps.store.top(BOARD_SIZE)
  const entries = rows.map((row, index) => ({
    rank: index + 1,
    code: row.public_code,
    name: nameOf(row.handle, row.public_code),
    views: Number(row.top_views),
    platform: row.top_platform,
  }))

  const body = { entries }
  if (user) {
    const entry = await deps.store.mine(user.id)
    const code = entry?.public_code || publicCode(user.id)
    const views = Number(entry?.top_views || 0)
    const visible = Boolean(entry) && !entry.hidden && views > 0
    const above = visible ? await deps.store.countAbove(views) : null
    body.me = {
      code,
      name: nameOf(entry?.handle, code),
      views,
      platform: entry?.top_platform || '',
      rank: visible && above < RANK_LOOKUP_LIMIT ? above + 1 : null,
      channel: channelState(entry, await deps.store.login(user.id)),
    }
  }

  // The anonymous board is the same for everyone, so it can be cached briefly.
  return json(200, body, { 'Cache-Control': user ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=300' })
}

const recent = (stamp, ms) => Boolean(stamp) && Date.now() - Date.parse(stamp) < ms

// The address Google sends the person back to. Only our own sites are allowed.
export function allowedOrigin(requested, config) {
  const allowed = [config.appOrigin, config.siteOrigin].filter(Boolean)
  return allowed.includes(requested) ? requested : config.siteOrigin
}
export const redirectUriFor = (origin) => `${origin}/api/oauth-callback`

// A short-lived Google access token from the member's saved login, or a Response to send back.
async function accessTokenFor(userId, deps) {
  const login = await deps.store.login(userId)
  if (!login) return { problem: json(200, { checked: false, reason: 'no_channel' }) }
  if (login.status === 'needs_reconnect' || !String(login.scopes || '').includes(READ_SCOPE)) return { problem: json(200, { checked: false, reason: 'needs_reconnect' }) }
  const { clientId, clientSecret, key } = deps.connect
  const result = await google.refresh({ refreshToken: decrypt(login.refresh_token_enc, key), clientId, clientSecret }, deps.fetchImpl)
  if (result.error === 'revoked') {
    await deps.store.setLoginStatus(userId, 'needs_reconnect')
    return { problem: json(200, { checked: false, reason: 'needs_reconnect' }) }
  }
  if (result.error) return { problem: fail(502, 'youtube_unavailable', 'Google did not respond. Try again in a moment.') }
  return { token: result.accessToken }
}

// Reads the member's channel and recent uploads, and keeps the most viewed one.
async function readTopVideo(entry, userId, token, deps) {
  const channel = await deps.youtube.myChannel(token)
  if (!channel) return json(200, { checked: false, reason: 'no_channel_on_account' })
  const owner = await deps.store.channelOwner(channel.id)
  if (owner && owner !== userId) return fail(409, 'channel_taken', 'That YouTube channel is already linked to another member.')
  const ids = channel.uploads ? await deps.youtube.uploadIds(channel.uploads, token) : []
  const views = ids.length ? await deps.youtube.fetchViews(ids, token) : new Map()
  let best = null
  for (const [id, count] of views) if (!best || count > best.views) best = { id, views: count }
  const handle = publicHandle(channel.handle) || ''
  await deps.store.saveEntry({
    user_id: userId,
    public_code: entry.public_code || publicCode(userId),
    channel_id: channel.id,
    verified_at: entry.verified_at || new Date().toISOString(),
    handle,
    top_views: best?.views || 0,
    top_platform: best ? 'YouTube' : '',
    top_video_id: best?.id || '',
    refreshed_at: new Date().toISOString(),
  })
  return json(200, { checked: true, videos: ids.length, views: best?.views || 0, handle })
}

// POST (signed in):
//   { action: 'connect', origin }  returns the Google address to send the member to
//   { action: 'unlink' }           revokes the login, deletes it, and takes the member off the board
//   { action: 'refresh' }          (default) reads the channel's views again, at most every 2 minutes
export async function handleBoardAct(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  const action = typeof body.action === 'string' ? body.action : 'refresh'
  const entry = (await deps.store.mine(user.id)) || { public_code: publicCode(user.id) }
  const code = entry.public_code || publicCode(user.id)

  if (!deps.connect) return fail(503, 'youtube_not_configured', 'Connecting YouTube is not switched on for this site yet.')

  try {
    if (action === 'connect') {
      const origin = allowedOrigin(body.origin, deps.connect)
      const state = signState({ uid: user.id, origin, exp: Date.now() + STATE_LIFETIME_MS }, deps.connect.key)
      return json(200, { url: google.authUrl({ clientId: deps.connect.clientId, redirectUri: redirectUriFor(origin), state }) })
    }

    if (action === 'unlink') {
      const login = await deps.store.login(user.id)
      if (login) {
        await google.revoke({ refreshToken: decrypt(login.refresh_token_enc, deps.connect.key) }, deps.fetchImpl).catch(() => {})
        await deps.store.removeLogin(user.id)
      }
      await deps.store.saveEntry({ user_id: user.id, public_code: code, channel_id: null, verified_at: null, handle: '', top_views: 0, top_platform: '', top_video_id: '' })
      return json(200, { done: true })
    }

    // refresh
    if (recent(entry.refreshed_at, REFRESH_COOLDOWN_MS)) return json(200, { checked: false, reason: 'recent' })
    const { token, problem } = await accessTokenFor(user.id, deps)
    if (problem) return problem
    return await readTopVideo(entry, user.id, token, deps)
  } catch (error) {
    if (error instanceof YouTubeError) {
      console.error('[leaderboard]', error.message)
      if (error.kind === 'denied') {
        await deps.store.setLoginStatus(user.id, 'needs_reconnect')
        return json(200, { checked: false, reason: 'needs_reconnect' })
      }
      return fail(503, error.kind === 'quota' ? 'youtube_quota' : 'youtube_unavailable', 'YouTube could not be reached just now. Try again later.')
    }
    // Two members linking the same channel at once: the database allows only one.
    if (/23505|duplicate key/i.test(error?.message || '')) return fail(409, 'channel_taken', 'That YouTube channel is already linked to another member.')
    throw error
  }
}

// GET /api/oauth-callback?code=...&state=...  Google sends the member's browser here.
// Nobody is "signed in" on this request: the signed state says who started it and where to go back.
export async function handleOauthCallback(request, deps) {
  const url = new URL(request.url)
  const fallback = deps.connect?.siteOrigin || ''
  const back = (origin, query) => new Response(null, { status: 302, headers: { Location: `${origin}/leaderboard?${query}`, 'Cache-Control': 'no-store' } })
  if (!deps.connect) return back(fallback, 'connect_error=unavailable')

  const state = verifyState(url.searchParams.get('state'), deps.connect.key, Date.now())
  if (!state) return back(fallback, 'connect_error=expired')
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
    provider: 'youtube',
    account_id: result.accountId,
    account_name: result.accountName,
    scopes: result.scopes,
    refresh_token_enc: encrypted,
    status: 'active',
    updated_at: new Date().toISOString(),
  })
  return back(origin, 'connected=youtube')
}
