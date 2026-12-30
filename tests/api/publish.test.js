// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decrypt, encrypt, signState } from '../../api/_lib/crypto.js'
import { APP_DAILY_LIMIT, createPublishStore, MEMBER_DAILY_LIMIT, handlePublishAct, handlePublishCallback, handlePublishRead, isPublishState } from '../../api/_lib/publish.js'
import { YOUTUBE_READ_SCOPE, YOUTUBE_UPLOAD_SCOPE, youtubePublish } from '../../api/_lib/providers.js'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const KEY = Buffer.alloc(32, 7)
const CONNECT = { clientId: 'cid', clientSecret: 'secret', key: KEY, appOrigin: 'https://app.example.test', siteOrigin: 'https://site.example.test' }

// In-memory database and a fake Google that answers like the real one.
function setup({ login = null, log = [], connect = CONNECT, google = {} } = {}) {
  const state = { login: login ? { ...login } : null, log: [...log], saved: [], revoked: false, calls: [] }
  const store = {
    login: async () => state.login,
    saveLogin: async (row) => { state.saved.push(row); state.login = { ...row } },
    setLoginStatus: async (_id, status) => { state.login = { ...state.login, status } },
    removeLogin: async () => { state.login = null },
    uploadsSince: async (_since, userId = null) => state.log.filter((e) => !userId || e.user_id === userId).length,
    logUpload: async (userId) => { state.log.push({ user_id: userId }) },
  }
  const fetchImpl = async (url, init) => {
    state.calls.push(String(url))
    if (String(url).includes('/revoke')) { state.revoked = true; return Response.json({}) }
    if (String(url).includes('openidconnect')) return Response.json({ sub: 'g1', email: 'me@example.test' })
    const body = new URLSearchParams(init?.body || '')
    if (body.get('grant_type') === 'refresh_token') return google.refresh || Response.json({ access_token: 'ya29.short' })
    return google.exchange || Response.json({ access_token: 'at', refresh_token: 'rt', scope: `openid email ${YOUTUBE_UPLOAD_SCOPE}` })
  }
  const deps = { store, connect, fetchImpl, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null) }
  const post = (body, token = 'good') => handlePublishAct(new Request('https://x/api/publish', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }), deps)
  const get = (token = 'good') => handlePublishRead(new Request('https://x/api/publish', { headers: token ? { authorization: `Bearer ${token}` } : {} }), deps)
  const callback = (params) => handlePublishCallback(new Request(`https://x/api/oauth-callback?${new URLSearchParams(params)}`), deps)
  return { state, deps, post, get, callback }
}

const activeLogin = (over = {}) => ({ refresh_token_enc: encrypt('refresh-secret', KEY), status: 'active', scopes: `openid email ${YOUTUBE_UPLOAD_SCOPE}`, account_name: 'me@example.test', ...over })
const stateFor = (over = {}) => signState({ uid: ME, origin: CONNECT.appOrigin, purpose: 'publish', exp: Date.now() + 60_000, ...over }, KEY)

describe('permissions', () => {
  it('asks Google for upload access only, never the broader or read-only scope', () => {
    const url = new URL(youtubePublish.authUrl({ clientId: 'cid', redirectUri: 'https://x/api/oauth-callback', state: 's' }))
    const scope = url.searchParams.get('scope')
    expect(scope).toContain(YOUTUBE_UPLOAD_SCOPE)
    expect(scope).not.toContain(YOUTUBE_READ_SCOPE)
    expect(scope).not.toContain('force-ssl')
  })
})

describe('status', () => {
  it('requires sign-in', async () => {
    expect((await setup().get(null)).status).toBe(401)
  })
  it('reports none, active and needs_reconnect, with uploads left today', async () => {
    expect(await (await setup().get()).json()).toMatchObject({ status: 'none', uploadsLeftToday: MEMBER_DAILY_LIMIT })
    const active = await (await setup({ login: activeLogin(), log: [{ user_id: ME }] }).get()).json()
    expect(active).toMatchObject({ status: 'active', accountName: 'me@example.test', uploadsLeftToday: MEMBER_DAILY_LIMIT - 1 })
    expect((await (await setup({ login: activeLogin({ status: 'needs_reconnect' }) }).get()).json()).status).toBe('needs_reconnect')
  })
  it('treats a login without the upload permission as needing a reconnect and never returns the token', async () => {
    const s = setup({ login: activeLogin({ scopes: `openid ${YOUTUBE_READ_SCOPE}` }) })
    const text = await (await s.get()).text()
    expect(JSON.parse(text).status).toBe('needs_reconnect')
    expect(text).not.toMatch(/refresh|enc/)
  })
})

describe('connect and disconnect', () => {
  it('start needs sign-in and returns a Google link with a signed publish state', async () => {
    expect((await setup().post({ action: 'start' }, null)).status).toBe(401)
    const body = await (await setup().post({ action: 'start', origin: CONNECT.appOrigin })).json()
    const state = new URL(body.url).searchParams.get('state')
    expect(isPublishState(state)).toBe(true)
    expect(new URL(body.url).searchParams.get('redirect_uri')).toBe(`${CONNECT.appOrigin}/api/oauth-callback`)
  })
  it('is unavailable without Google settings', async () => {
    expect((await setup({ connect: null }).post({ action: 'start' })).status).toBe(503)
  })
  it('disconnect revokes at Google and deletes the saved login', async () => {
    const s = setup({ login: activeLogin() })
    expect((await s.post({ action: 'disconnect' })).status).toBe(200)
    expect(s.state.login).toBeNull()
    expect(s.state.revoked).toBe(true)
  })
  it('rejects unknown actions and bad bodies', async () => {
    expect((await setup().post({ action: 'delete-everything' })).status).toBe(400)
  })
})

describe('upload token', () => {
  it('needs a connection first', async () => {
    expect((await setup().post({ action: 'token' })).status).toBe(404)
  })
  it('hands out a short-lived token, logs it, and never sends the stored login', async () => {
    const s = setup({ login: activeLogin() })
    const response = await s.post({ action: 'token' })
    const text = await response.text()
    expect(response.status).toBe(200)
    expect(JSON.parse(text)).toEqual({ accessToken: 'ya29.short' })
    expect(text).not.toContain('refresh-secret')
    expect(s.state.log).toEqual([{ user_id: ME }])
  })
  it('stops a member after their daily limit, and everyone after the app-wide limit', async () => {
    const mine = Array.from({ length: MEMBER_DAILY_LIMIT }, () => ({ user_id: ME }))
    const limited = await setup({ login: activeLogin(), log: mine }).post({ action: 'token' })
    expect(limited.status).toBe(429)
    expect((await limited.json()).error.code).toBe('member_limit')
    const everyone = Array.from({ length: APP_DAILY_LIMIT }, () => ({ user_id: OTHER }))
    const s = setup({ login: activeLogin(), log: everyone })
    const appLimited = await s.post({ action: 'token' })
    expect(appLimited.status).toBe(429)
    expect((await appLimited.json()).error.code).toBe('app_limit')
    expect(s.state.log).toHaveLength(APP_DAILY_LIMIT)
  })
  it('marks the connection needs_reconnect when Google says access was removed, and logs nothing', async () => {
    const s = setup({ login: activeLogin(), google: { refresh: Response.json({ error: 'invalid_grant' }, { status: 400 }) } })
    const response = await s.post({ action: 'token' })
    expect(response.status).toBe(409)
    expect(s.state.login.status).toBe('needs_reconnect')
    expect(s.state.log).toHaveLength(0)
  })
  it('refuses a login that lacks the upload permission', async () => {
    expect((await setup({ login: activeLogin({ scopes: `openid ${YOUTUBE_READ_SCOPE}` }) }).post({ action: 'token' })).status).toBe(409)
  })
  it('reports a Google outage without logging an upload', async () => {
    const s = setup({ login: activeLogin(), google: { refresh: Response.json({}, { status: 500 }) } })
    expect((await s.post({ action: 'token' })).status).toBe(502)
    expect(s.state.log).toHaveLength(0)
  })
})

describe('callback', () => {
  const where = (response) => new URL(response.headers.get('location'))
  it('saves an encrypted publishing login and returns to Settings', async () => {
    const s = setup()
    const response = await s.callback({ code: 'c', state: stateFor() })
    expect(response.status).toBe(302)
    expect(where(response).pathname + where(response).search).toBe('/settings?connected=youtube_publish')
    expect(s.state.saved[0]).toMatchObject({ user_id: ME, status: 'active', account_name: 'me@example.test' })
    expect(decrypt(s.state.saved[0].refresh_token_enc, KEY)).toBe('rt')
  })
  it('sends the member back with a reason when it fails', async () => {
    expect(where(await setup().callback({ code: 'c', state: 'garbage' })).search).toBe('?connect_error=expired')
    expect(where(await setup().callback({ error: 'access_denied', state: stateFor() })).search).toBe('?connect_error=denied')
    // A leaderboard (non-publish) state must not be accepted here.
    expect(where(await setup().callback({ code: 'c', state: stateFor({ purpose: undefined }) })).search).toBe('?connect_error=expired')
    const noPermission = await setup({ google: { exchange: Response.json({ access_token: 'at', refresh_token: 'rt', scope: 'openid email' }) } }).callback({ code: 'c', state: stateFor() })
    expect(where(noPermission).search).toBe('?connect_error=missing_permission')
  })
  it('keeps an earlier refresh token when Google sends none', async () => {
    const s = setup({ login: activeLogin(), google: { exchange: Response.json({ access_token: 'at', scope: `openid email ${YOUTUBE_UPLOAD_SCOPE}` }) } })
    await s.callback({ code: 'c', state: stateFor() })
    expect(decrypt(s.state.saved[0].refresh_token_enc, KEY)).toBe('refresh-secret')
  })
})

describe('store', () => {
  it('keeps the publishing login separate from the read-only Leaderboard login', async () => {
    const calls = []
    const rest = { select: async (t, q) => { calls.push(['select', t, q]); return [] }, upsert: async (t, row) => calls.push(['upsert', t, row]), patch: async (t, q) => calls.push(['patch', t, q]), remove: async (t, q) => calls.push(['remove', t, q]), insert: async (t, row) => calls.push(['insert', t, row]) }
    const store = createPublishStore(rest)
    await store.login(ME); await store.saveLogin({ user_id: ME }); await store.setLoginStatus(ME, 'needs_reconnect'); await store.removeLogin(ME); await store.uploadsSince('2026-01-01T00:00:00Z', ME); await store.logUpload(ME)
    for (const [, , arg] of calls.filter((c) => c[1] === 'platform_connections')) {
      expect(JSON.stringify(arg)).toContain('youtube_publish')
      expect(JSON.stringify(arg)).not.toMatch(/provider=eq\.youtube(&|$|")/)
    }
    expect(calls.find((c) => c[0] === 'insert')).toEqual(['insert', 'youtube_upload_log', { user_id: ME }])
  })
})

describe('database migration', () => {
  it('locks the upload log down and allows the new provider value', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0018_youtube_publishing.sql', import.meta.url), 'utf8')
    expect(sql).toMatch(/youtube_upload_log enable row level security/)
    expect(sql).not.toMatch(/create policy/i)
    expect(sql).toMatch(/provider in \('youtube', 'youtube_publish'\)/)
    expect(sql).not.toMatch(/drop table/i)
  })
})
