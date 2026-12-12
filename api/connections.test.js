// @vitest-environment node
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { decrypt, encrypt, parseKey, signState, verifyState } from './_lib/crypto.js'
import { handleConnectionsAction, handleConnectionsRead, handleOauthCallback } from './_lib/connectionsHandlers.js'
import { readConnectionsEnv } from './_lib/connectionsEnv.js'
import { createConnectionStore } from './_lib/connectionsStore.js'
import { serveConnections } from './_lib/connectionsRuntime.js'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const KEY_TEXT = randomBytes(32).toString('base64')
const KEY = parseKey(KEY_TEXT)
const ENV = {
  APP_URL: 'https://app.example.com/', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service',
  CONNECTIONS_ENCRYPTION_KEY: KEY_TEXT, GOOGLE_CLIENT_ID: 'cid.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'secret',
}
const { config } = readConnectionsEnv(ENV)
const NOW = 1_800_000_000_000

function memoryStore() {
  const rows = []
  return {
    rows,
    list: async (uid) => rows.filter((r) => r.user_id === uid).map((r) => Object.fromEntries(Object.entries(r).filter(([key]) => key !== 'refresh_token_enc'))),
    get: async (uid, p) => rows.find((r) => r.user_id === uid && r.provider === p) || null,
    save: async (row) => { const i = rows.findIndex((r) => r.user_id === row.user_id && r.provider === row.provider); if (i >= 0) rows[i] = { ...rows[i], ...row }; else rows.push(row) },
    setStatus: async (uid, p, status) => { const r = rows.find((x) => x.user_id === uid && x.provider === p); if (r) r.status = status },
    remove: async (uid, p) => { const i = rows.findIndex((r) => r.user_id === uid && r.provider === p); if (i >= 0) rows.splice(i, 1) },
  }
}

// A stand-in for Google's token, profile and revoke addresses.
function fakeGoogle({ scope = 'openid email https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl', refresh = 'refresh-1', refreshError = null } = {}) {
  return vi.fn(async (url, init) => {
    const u = String(url)
    const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body })
    if (u.includes('/token')) {
      const form = new URLSearchParams(init.body)
      if (form.get('grant_type') === 'refresh_token') return refreshError ? reply({ error: refreshError }, false, 400) : reply({ access_token: 'access-1', expires_in: 3599 })
      return reply({ access_token: 'access-0', refresh_token: refresh || undefined, scope })
    }
    if (u.includes('userinfo')) return reply({ sub: 'g-1', email: 'me@example.com' })
    return reply({})
  })
}

const freeBillingStore = {
  getPlanOverride: async () => null,
  getSubscriptions: async () => [],
}
const creatorBillingStore = {
  getPlanOverride: async () => null,
  getSubscriptions: async () => [{ plan_id: 'creator', status: 'active' }],
}
const deps = (over = {}) => ({
  config, now: () => NOW, store: memoryStore(), fetchImpl: fakeGoogle(), billingStore: freeBillingStore,
  authenticate: async (request) => (request.headers.get('authorization') === 'Bearer a' ? { id: A } : request.headers.get('authorization') === 'Bearer b' ? { id: B } : null),
  ...over,
})
const post = (body, token = 'a') => new Request('https://app.example.com/api/connections', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const get = (token = 'a') => new Request('https://app.example.com/api/connections', { headers: token ? { authorization: `Bearer ${token}` } : {} })
const callback = (query) => new Request(`https://app.example.com/api/oauth-callback?${query}`)
const goodState = (uid = A) => signState({ uid, provider: 'youtube', exp: NOW + 60_000 }, KEY)

describe('stored-login protection', () => {
  it('encrypts and decrypts, never stores plain text, and detects tampering', () => {
    const sealed = encrypt('refresh-secret', KEY)
    expect(sealed).not.toContain('refresh-secret')
    expect(decrypt(sealed, KEY)).toBe('refresh-secret')
    const broken = sealed.slice(0, -2) + (sealed.endsWith('AA') ? 'BB' : 'AA')
    expect(() => decrypt(broken, KEY)).toThrow()
    expect(() => decrypt(sealed, parseKey(randomBytes(32).toString('base64')))).toThrow()
  })
  it('rejects forged, edited and expired state', () => {
    const good = goodState()
    expect(verifyState(good, KEY, NOW)?.uid).toBe(A)
    const [data] = good.split('.')
    expect(verifyState(`${data}.forged`, KEY, NOW)).toBeNull()
    const edited = Buffer.from(JSON.stringify({ uid: B, provider: 'youtube', exp: NOW + 60_000 })).toString('base64url')
    expect(verifyState(`${edited}.${good.split('.')[1]}`, KEY, NOW)).toBeNull()
    expect(verifyState(good, KEY, NOW + 120_000)).toBeNull()
    expect(verifyState(good, parseKey(randomBytes(32).toString('base64')), NOW)).toBeNull()
  })
  it('rejects a key of the wrong size', () => {
    expect(readConnectionsEnv({ ...ENV, CONNECTIONS_ENCRYPTION_KEY: 'short' }).ok).toBe(false)
  })
})

describe('setting names', () => {
  it('finds the client secret even if its name was typed in a different case', () => {
    const { GOOGLE_CLIENT_SECRET, ...rest } = ENV
    expect(readConnectionsEnv({ ...rest, Google_Client_secret: GOOGLE_CLIENT_SECRET }).config.providers.youtube.configured).toBe(true)
    expect(readConnectionsEnv(rest).config.providers.youtube.configured).toBe(false)
  })
})

describe('listing and starting', () => {
  it('needs sign-in', async () => {
    expect((await handleConnectionsRead(get(null), deps())).status).toBe(401)
    expect((await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }, 'nobody'), deps())).status).toBe(401)
  })
  it('lists YouTube as available and the rest honestly as unavailable', async () => {
    const { platforms } = await (await handleConnectionsRead(get(), deps())).json()
    expect(platforms.find((p) => p.id === 'youtube')).toMatchObject({ available: true, status: 'not_connected' })
    expect(platforms.find((p) => p.id === 'instagram')).toMatchObject({ available: false, status: 'unavailable' })
  })
  it('reports a platform without server credentials as unavailable', async () => {
    const bare = readConnectionsEnv({ ...ENV, GOOGLE_CLIENT_SECRET: '' }).config
    const { platforms } = await (await handleConnectionsRead(get(), deps({ config: bare }))).json()
    expect(platforms.find((p) => p.id === 'youtube').available).toBe(false)
    expect((await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }), deps({ config: bare }))).status).toBe(503)
  })
  it('builds a Google address that asks for a lasting (offline) login and the upload permission', async () => {
    const { url } = await (await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }), deps({ billingStore: creatorBillingStore }))).json()
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(parsed.searchParams.get('access_type')).toBe('offline')
    expect(parsed.searchParams.get('scope')).toContain('youtube.upload')
    expect(parsed.searchParams.get('scope')).toContain('youtube.force-ssl')
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://app.example.com/api/oauth-callback')
    expect(verifyState(parsed.searchParams.get('state'), KEY, NOW)?.uid).toBe(A)
  })
  it('blocks free users from starting a paid YouTube connection', async () => {
    const response = await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }), deps())
    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('feature_not_in_plan')
  })
  it('honours the server-only Agency grant without requiring a Dodo subscription', async () => {
    const billingStore = {
      getPlanOverride: async () => ({ active: true, plan_id: 'agency', expires_at: null }),
      getSubscriptions: async () => [],
    }
    const response = await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }), deps({ billingStore }))
    expect(response.status).toBe(200)
  })
  it('enforces the connected-account quota before starting another connection', async () => {
    const d = deps({ billingStore: creatorBillingStore })
    d.store.rows.push(
      { user_id: A, provider: 'instagram', status: 'active' },
      { user_id: A, provider: 'facebook', status: 'active' },
      { user_id: A, provider: 'tiktok', status: 'active' },
    )
    const response = await handleConnectionsAction(post({ action: 'start', provider: 'youtube' }), d)
    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('plan_limit_reached')
  })
  it('refuses unknown platforms and actions', async () => {
    expect((await handleConnectionsAction(post({ action: 'start', provider: 'myspace' }), deps())).status).toBe(400)
    expect((await handleConnectionsAction(post({ action: 'explode', provider: 'youtube' }), deps())).status).toBe(400)
  })
})

describe('oauth callback', () => {
  it('saves the connection for the person who started it, encrypted', async () => {
    const d = deps()
    const response = await handleOauthCallback(callback(`code=c&state=${goodState()}`), d)
    expect(response.headers.get('location')).toBe('https://app.example.com/settings?connected=youtube')
    expect(d.store.rows).toHaveLength(1)
    expect(d.store.rows[0]).toMatchObject({ user_id: A, provider: 'youtube', account_name: 'me@example.com', status: 'active' })
    expect(d.store.rows[0].refresh_token_enc).not.toContain('refresh-1')
    expect(decrypt(d.store.rows[0].refresh_token_enc, KEY)).toBe('refresh-1')
  })
  it('refuses forged, expired and denied returns without saving anything', async () => {
    for (const query of [`code=c&state=nope`, `code=c&state=${signState({ uid: A, provider: 'youtube', exp: NOW - 1 }, KEY)}`]) {
      const d = deps()
      expect((await handleOauthCallback(callback(query), d)).headers.get('location')).toContain('connect_error=expired')
      expect(d.store.rows).toHaveLength(0)
    }
    const d = deps()
    expect((await handleOauthCallback(callback(`error=access_denied&state=${goodState()}`), d)).headers.get('location')).toContain('connect_error=denied')
    expect(d.store.rows).toHaveLength(0)
  })
  it('refuses a connection where a required YouTube permission was unticked', async () => {
    const d = deps({ fetchImpl: fakeGoogle({ scope: 'openid email' }) })
    expect((await handleOauthCallback(callback(`code=c&state=${goodState()}`), d)).headers.get('location')).toContain('missing_permission')
    expect(d.store.rows).toHaveLength(0)
  })
  it('keeps the existing login when Google sends no new one, and refuses when there is none', async () => {
    const d = deps()
    await handleOauthCallback(callback(`code=c&state=${goodState()}`), d)
    const before = d.store.rows[0].refresh_token_enc
    d.fetchImpl = fakeGoogle({ refresh: '' })
    await handleOauthCallback(callback(`code=c&state=${goodState()}`), d)
    expect(d.store.rows[0].refresh_token_enc).toBe(before)
    const fresh = deps({ fetchImpl: fakeGoogle({ refresh: '' }) })
    expect((await handleOauthCallback(callback(`code=c&state=${goodState()}`), fresh)).headers.get('location')).toContain('no_refresh_token')
  })
})

describe('using and removing a connection', () => {
  async function connected() {
    const d = deps()
    await handleOauthCallback(callback(`code=c&state=${goodState()}`), d)
    return d
  }
  it('never shows the stored login in the list', async () => {
    const d = await connected()
    const text = await (await handleConnectionsRead(get(), d)).text()
    expect(text).not.toContain('refresh')
    expect(JSON.parse(text).platforms.find((p) => p.id === 'youtube')).toMatchObject({ status: 'active', accountName: 'me@example.com' })
  })
  it('blocks free users from obtaining a YouTube access token through the API', async () => {
    const d = await connected()
    const response = await handleConnectionsAction(post({ action: 'token', provider: 'youtube' }), d)
    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('feature_not_in_plan')
    expect(d.fetchImpl.mock.calls.some(([url, init]) => String(url).includes('/token') && new URLSearchParams(init?.body || '').get('grant_type') === 'refresh_token')).toBe(false)
  })
  it('issues a short-lived access token for an entitled plan', async () => {
    const d = await connected()
    d.billingStore = creatorBillingStore
    expect(await (await handleConnectionsAction(post({ action: 'token', provider: 'youtube' }), d)).json()).toEqual({ accessToken: 'access-1', expiresIn: 3599 })
  })
  it('does not hand one account’s connection to another account', async () => {
    const d = await connected()
    d.billingStore = creatorBillingStore
    expect((await handleConnectionsAction(post({ action: 'token', provider: 'youtube' }, 'b'), d)).status).toBe(404)
    await handleConnectionsAction(post({ action: 'disconnect', provider: 'youtube' }, 'b'), d)
    expect(d.store.rows).toHaveLength(1)
  })
  it('flags the connection when the person removed access at Google', async () => {
    const d = await connected()
    d.billingStore = creatorBillingStore
    d.fetchImpl = fakeGoogle({ refreshError: 'invalid_grant' })
    const response = await handleConnectionsAction(post({ action: 'token', provider: 'youtube' }), d)
    expect(response.status).toBe(409)
    expect(d.store.rows[0].status).toBe('needs_reconnect')
  })
  it('disconnects: tells Google and deletes the saved login', async () => {
    const d = await connected()
    await handleConnectionsAction(post({ action: 'disconnect', provider: 'youtube' }), d)
    expect(d.store.rows).toHaveLength(0)
    expect(d.fetchImpl.mock.calls.some(([url]) => String(url).includes('revoke'))).toBe(true)
  })
})

describe('setup and database shape', () => {
  it('answers 503 (not a crash) when the server is not configured', async () => {
    const response = await serveConnections(get(), () => { throw new Error('should not run') }, { error: 'x' })
    expect(response.status).toBe(503)
  })
  it('only asks the database for columns that exist in the migration', async () => {
    const sql = readFileSync(new URL('../supabase/migrations/0004_connections.sql', import.meta.url), 'utf8')
    const queries = []
    const rest = { select: async (t, q) => { queries.push(q); return [] }, upsert: async () => {}, patch: async (t, q, v) => { queries.push(q, Object.keys(v).join(',')) }, remove: async (t, q) => { queries.push(q) } }
    const store = createConnectionStore(rest)
    await store.list(A); await store.get(A, 'youtube'); await store.setStatus(A, 'youtube', 'active'); await store.remove(A, 'youtube')
    const used = queries.join('&').match(/[a-z_]+(?==|,|$)/g) || []
    const known = new Set(['select', 'order', 'limit', 'eq', 'asc', 'user_id', 'provider', 'account_id', 'account_name', 'scopes', 'status', 'connected_at', 'updated_at'])
    for (const column of used.filter((c) => !known.has(c))) expect(sql, column).toContain(column)
    for (const column of ['user_id', 'provider', 'account_name', 'status', 'connected_at', 'updated_at']) expect(sql).toContain(column)
  })
})
