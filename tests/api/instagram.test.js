// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decrypt, encrypt, signState } from '../../api/_lib/crypto.js'
import { CAPTION_MAX, INSTAGRAM_SCOPES, MEMBER_DAILY_LIMIT, createInstagramStore, handleInstagramCallback, isOwnStorageLink, statePurpose } from '../../api/_lib/instagram.js'
import { routePublishAct, routePublishRead } from '../../api/_lib/publishRoutes.js'

const ME = '11111111-1111-4111-8111-111111111111'
const KEY = Buffer.alloc(32, 9)
const CONNECT = { appId: 'app1', appSecret: 'sec', key: KEY, appOrigin: 'https://app.example.test', siteOrigin: 'https://site.example.test' }
const SUPA = 'https://proj.supabase.co'
const VIDEO = `${SUPA}/storage/v1/object/sign/media/${ME}/file1?token=abc`
const DAY = 24 * 3600 * 1000

const login = (over = {}) => ({ refresh_token_enc: encrypt('IGtoken', KEY), status: 'active', scopes: INSTAGRAM_SCOPES.join(' '), account_id: '178414', account_name: '@nova', expires_at: new Date(Date.now() + 50 * DAY).toISOString(), ...over })

// In-memory database and a fake Instagram that answers like the real one.
function setup({ saved = null, log = 0, connect = CONNECT, fake = {} } = {}) {
  const state = { login: saved ? { ...saved } : null, log, saves: [], calls: [] }
  const igStore = {
    login: async () => state.login,
    saveLogin: async (row) => { state.saves.push(row); state.login = { ...row } },
    setLoginStatus: async (_id, status) => { state.login = { ...state.login, status } },
    removeLogin: async () => { state.login = null },
    postsSince: async () => state.log,
    logPost: async () => { state.log += 1 },
  }
  const fetchImpl = async (url, init) => {
    const u = String(url)
    state.calls.push({ url: u, body: init?.body ? Object.fromEntries(new URLSearchParams(init.body)) : null })
    for (const [needle, response] of Object.entries(fake)) if (u.includes(needle)) return typeof response === 'function' ? response(u, init) : response
    if (u.includes('api.instagram.com/oauth/access_token')) return Response.json({ access_token: 'short', user_id: 1, permissions: INSTAGRAM_SCOPES.join(',') })
    if (u.includes('ig_exchange_token')) return Response.json({ access_token: 'LONG', expires_in: 5183944 })
    if (u.includes('refresh_access_token')) return Response.json({ access_token: 'RENEWED', expires_in: 5183944 })
    if (u.includes('/me?')) return Response.json({ user_id: '178414', username: 'nova', account_type: 'MEDIA_CREATOR' })
    if (u.endsWith('/media')) return Response.json({ id: '90000001' })
    if (u.endsWith('/media_publish')) return Response.json({ id: '555555' })
    if (u.includes('/90000001?')) return Response.json({ status_code: 'FINISHED', status: 'Finished' })
    if (u.includes('/555555?')) return Response.json({ permalink: 'https://www.instagram.com/reel/abc/' })
    return Response.json({}, { status: 404 })
  }
  const deps = { igStore, store: {}, instagramConnect: connect, supabaseOrigin: SUPA, fetchImpl, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null) }
  const post = (body, token = 'good') => routePublishAct(new Request('https://x/api/publish', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ platform: 'instagram', ...body }) }), deps)
  const get = (token = 'good') => routePublishRead(new Request('https://x/api/publish?platform=instagram', { headers: token ? { authorization: `Bearer ${token}` } : {} }), deps)
  const callback = (params) => handleInstagramCallback(new Request(`https://x/api/oauth-callback?${new URLSearchParams(params)}`), deps)
  return { state, post, get, callback }
}
const stateFor = (over = {}) => signState({ uid: ME, origin: CONNECT.appOrigin, purpose: 'instagram', exp: Date.now() + 60_000, ...over }, KEY)
const where = (response) => new URL(response.headers.get('location'))

describe('permissions and routing', () => {
  it('asks only to read the account and publish, never comments or messages', () => {
    expect(INSTAGRAM_SCOPES).toEqual(['instagram_business_basic', 'instagram_business_content_publish'])
  })
  it('reads the connection purpose from a signed state', () => {
    expect(statePurpose(stateFor())).toBe('instagram')
    expect(statePurpose('garbage')).toBe('')
  })
  it('only accepts temporary links from the app\'s own private storage', () => {
    expect(isOwnStorageLink(VIDEO, SUPA)).toBe(true)
    expect(isOwnStorageLink('https://evil.example/storage/v1/object/sign/media/x?token=1', SUPA)).toBe(false)
    expect(isOwnStorageLink(`${SUPA}/storage/v1/object/public/media/x`, SUPA)).toBe(false)
    expect(isOwnStorageLink(`${SUPA}/storage/v1/object/sign/media/x`, SUPA)).toBe(false)
    expect(isOwnStorageLink('not a url', SUPA)).toBe(false)
  })
})

describe('status', () => {
  it('requires sign-in and reports none, active, needs_reconnect and posts left', async () => {
    expect((await setup().get(null)).status).toBe(401)
    expect(await (await setup().get()).json()).toMatchObject({ status: 'none', postsLeftToday: MEMBER_DAILY_LIMIT })
    expect(await (await setup({ saved: login(), log: 2 }).get()).json()).toMatchObject({ status: 'active', accountName: '@nova', postsLeftToday: MEMBER_DAILY_LIMIT - 2 })
    expect((await (await setup({ saved: login({ expires_at: new Date(Date.now() - 1000).toISOString() }) }).get()).json()).status).toBe('needs_reconnect')
    expect((await (await setup({ saved: login({ scopes: 'instagram_business_basic' }) }).get()).json()).status).toBe('needs_reconnect')
  })
  it('never returns the saved login', async () => {
    expect(await (await setup({ saved: login() }).get()).text()).not.toMatch(/IGtoken|refresh_token|enc/)
  })
})

describe('connect', () => {
  it('start returns an Instagram link with the signed state and the two scopes', async () => {
    const body = await (await setup().post({ action: 'start', origin: CONNECT.appOrigin })).json()
    const url = new URL(body.url)
    expect(url.hostname).toBe('www.instagram.com')
    expect(url.searchParams.get('scope')).toBe(INSTAGRAM_SCOPES.join(','))
    expect(statePurpose(url.searchParams.get('state'))).toBe('instagram')
  })
  it('is unavailable without the Instagram app settings', async () => {
    expect((await setup({ connect: null }).post({ action: 'start' })).status).toBe(503)
  })
  it('disconnect deletes the saved login', async () => {
    const s = setup({ saved: login() })
    expect((await s.post({ action: 'disconnect' })).status).toBe(200)
    expect(s.state.login).toBeNull()
  })
})

describe('callback', () => {
  it('saves an encrypted 60-day login and returns to Settings', async () => {
    const s = setup()
    const response = await s.callback({ code: 'c#_', state: stateFor() })
    expect(where(response).search).toBe('?connected=instagram&platform=instagram')
    const row = s.state.saves[0]
    expect(row).toMatchObject({ user_id: ME, account_id: '178414', account_name: '@nova', status: 'active' })
    expect(decrypt(row.refresh_token_enc, KEY)).toBe('LONG')
    expect(Date.parse(row.expires_at) - Date.now()).toBeGreaterThan(50 * DAY)
    expect(s.state.calls[0].body.code).toBe('c') // the "#_" Instagram appends is not part of the code
  })
  it('accepts the older response shape with a data list', async () => {
    const fake = { 'oauth/access_token': Response.json({ data: [{ access_token: 'short', user_id: 1, permissions: INSTAGRAM_SCOPES.join(',') }] }) }
    expect(where(await setup({ fake }).callback({ code: 'c', state: stateFor() })).search).toContain('connected=instagram')
  })
  it('refuses a personal account, a missing permission, a denial and a bad state', async () => {
    const personal = { '/me?': Response.json({ user_id: '1', username: 'x', account_type: 'PERSONAL' }) }
    const s = setup({ fake: personal })
    expect(where(await s.callback({ code: 'c', state: stateFor() })).search).toContain('connect_error=not_professional')
    expect(s.state.saves).toHaveLength(0)
    const partial = { 'oauth/access_token': Response.json({ access_token: 's', user_id: 1, permissions: 'instagram_business_basic' }) }
    expect(where(await setup({ fake: partial }).callback({ code: 'c', state: stateFor() })).search).toContain('connect_error=missing_permission')
    expect(where(await setup().callback({ error: 'access_denied', state: stateFor() })).search).toContain('connect_error=denied')
    expect(where(await setup().callback({ code: 'c', state: stateFor({ purpose: 'publish' }) })).search).toContain('connect_error=expired')
    expect(where(await setup().callback({ code: 'c', state: 'garbage' })).search).toContain('connect_error=expired')
  })
})

describe('publishing a Reel', () => {
  it('needs a connection', async () => {
    expect((await setup().post({ action: 'publish', videoUrl: VIDEO })).status).toBe(404)
  })
  it('creates a REELS container from the video link and caption, and logs it', async () => {
    const s = setup({ saved: login() })
    const response = await s.post({ action: 'publish', videoUrl: VIDEO, caption: 'x'.repeat(CAPTION_MAX + 50) })
    expect(await response.json()).toEqual({ containerId: '90000001' })
    const call = s.state.calls.find((c) => c.url.endsWith('/178414/media'))
    expect(call.body).toMatchObject({ media_type: 'REELS', video_url: VIDEO, access_token: 'IGtoken' })
    expect(call.body.caption).toHaveLength(CAPTION_MAX)
    expect(s.state.log).toBe(1)
  })
  it('refuses a video link that is not from the app\'s own storage, and logs nothing', async () => {
    const s = setup({ saved: login() })
    expect((await s.post({ action: 'publish', videoUrl: 'https://evil.example/v.mp4' })).status).toBe(400)
    expect(s.state.log).toBe(0)
    expect(s.state.calls).toHaveLength(0)
  })
  it('stops a member after the daily limit', async () => {
    const response = await setup({ saved: login(), log: MEMBER_DAILY_LIMIT }).post({ action: 'publish', videoUrl: VIDEO })
    expect(response.status).toBe(429)
  })
  it('passes on Instagram\'s own reason when it refuses, and does not log', async () => {
    const fake = { '/media': Response.json({ error: { message: 'bad', error_user_msg: 'The video is too long.' } }, { status: 400 }) }
    const s = setup({ saved: login(), fake })
    const response = await s.post({ action: 'publish', videoUrl: VIDEO })
    expect(response.status).toBe(502)
    expect((await response.json()).error.message).toBe('The video is too long.')
    expect(s.state.log).toBe(0)
  })
  it('renews a login that is running low and saves the new one', async () => {
    const s = setup({ saved: login({ expires_at: new Date(Date.now() + 5 * DAY).toISOString() }) })
    await s.post({ action: 'publish', videoUrl: VIDEO })
    expect(decrypt(s.state.saves.at(-1).refresh_token_enc, KEY)).toBe('RENEWED')
    expect(s.state.calls.find((c) => c.url.endsWith('/media')).body.access_token).toBe('RENEWED')
  })
  it('asks to reconnect when Instagram no longer accepts the login', async () => {
    const fake = { refresh_access_token: Response.json({ error: { message: 'expired' } }, { status: 400 }) }
    const s = setup({ saved: login({ expires_at: new Date(Date.now() + 5 * DAY).toISOString() }), fake })
    expect((await s.post({ action: 'publish', videoUrl: VIDEO })).status).toBe(409)
    expect(s.state.login.status).toBe('needs_reconnect')
  })
  it('reports processing state, then publishes and returns the link', async () => {
    const s = setup({ saved: login() })
    expect(await (await s.post({ action: 'status', containerId: '90000001' })).json()).toMatchObject({ state: 'FINISHED' })
    expect(await (await s.post({ action: 'finish', containerId: '90000001' })).json()).toEqual({ mediaId: '555555', url: 'https://www.instagram.com/reel/abc/' })
    expect((await s.post({ action: 'status', containerId: '../../me' })).status).toBe(400)
  })
})

describe('store and migration', () => {
  it('keeps Instagram rows apart from the YouTube ones', async () => {
    const calls = []
    const rest = { select: async (t, q) => { calls.push(q); return [] }, upsert: async (t, row) => calls.push(JSON.stringify(row)), patch: async (t, q) => calls.push(q), remove: async (t, q) => calls.push(q), insert: async (t, row) => calls.push(JSON.stringify(row)) }
    const store = createInstagramStore(rest)
    await store.login(ME); await store.saveLogin({ user_id: ME }); await store.setLoginStatus(ME, 'x'); await store.removeLogin(ME)
    for (const entry of calls) expect(entry).toContain('instagram')
  })
  it('locks the post log down and allows the new provider', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0019_instagram_publishing.sql', import.meta.url), 'utf8')
    expect(sql).toMatch(/instagram_publish_log enable row level security/)
    expect(sql).not.toMatch(/create policy|drop table/i)
    expect(sql).toMatch(/provider in \('youtube', 'youtube_publish', 'instagram'\)/)
  })
})
