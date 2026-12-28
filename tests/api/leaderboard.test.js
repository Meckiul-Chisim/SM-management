// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { YouTubeError, fetchViews, myChannel, uploadIds } from '../../api/_lib/youtube.js'
import { decrypt, encrypt, signState, verifyState } from '../../api/_lib/crypto.js'
import { BOARD_SIZE, channelState, handleBoardAct, handleBoardRead, handleOauthCallback, publicCode } from '../../api/_lib/leaderboard.js'

const ME = '11111111-1111-4111-8111-111111111111'
const row = (code, views, over = {}) => ({ public_code: code, handle: '', hidden: false, top_views: views, top_platform: 'YouTube', ...over })

function setup(entries = [], mine = null) {
  const store = {
    top: async (limit) => entries.filter((e) => !e.hidden && e.top_views > 0).sort((a, b) => b.top_views - a.top_views).slice(0, limit),
    mine: async () => mine,
    login: async () => null,
    countAbove: async (views) => entries.filter((e) => !e.hidden && e.top_views > views).length,
  }
  const deps = { store, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null) }
  const get = (token) => handleBoardRead(new Request('https://x/api/leaderboard', { headers: token ? { authorization: `Bearer ${token}` } : {} }), deps)
  return { get }
}

describe('public board', () => {
  it('needs no sign-in and shows only public fields, highest views first', async () => {
    const { get } = setup([row('AAAAA', 500), row('BBBBB', 9000, { handle: 'nova.studio' }), row('CCCCC', 0), row('DDDDD', 70000, { hidden: true })])
    const response = await get()
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage')
    const body = await response.json()
    expect(body.entries).toEqual([
      { rank: 1, code: 'BBBBB', name: '@nova.studio', views: 9000, platform: 'YouTube' },
      { rank: 2, code: 'AAAAA', name: 'Creator AAAAA', views: 500, platform: 'YouTube' },
    ])
    expect(body.me).toBeUndefined()
    expect(JSON.stringify(body)).not.toMatch(/user_id|email/)
  })
  it('limits the board size', async () => {
    const { get } = setup(Array.from({ length: BOARD_SIZE + 20 }, (_, i) => row(`C${i}`.padEnd(5, '0'), 1000 + i)))
    expect((await (await get()).json()).entries).toHaveLength(BOARD_SIZE)
  })
  it('adds the caller\'s own listing and rank when signed in, and is never cached', async () => {
    const mine = row('BD766', 800, { handle: 'me_creator' })
    const { get } = setup([row('AAAAA', 5000), mine, row('CCCCC', 100)], mine)
    const response = await get('good')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect((await response.json()).me).toEqual({ code: 'BD766', name: '@me_creator', views: 800, platform: 'YouTube', rank: 2, channel: { status: 'none' } })
  })
  it('gives a member without an entry yet their code and no rank; a bad token is treated as anonymous', async () => {
    const { get } = setup([row('AAAAA', 5000)], null)
    expect((await (await get('good')).json()).me).toMatchObject({ code: publicCode(ME), name: `Creator ${publicCode(ME)}`, views: 0, rank: null })
    expect((await (await get('bad')).json()).me).toBeUndefined()
  })
  it('hides a hidden member\'s rank', async () => {
    const mine = row('BD766', 800, { hidden: true })
    const { get } = setup([row('AAAAA', 5000)], mine)
    expect((await (await get('good')).json()).me).toMatchObject({ rank: null })
  })
})

describe('public code and migration', () => {
  it('matches the value the database computes for the same id', () => {
    expect(publicCode('11111111-1111-4111-8111-111111111111')).toBe('BD766')
  })
  it('locks the table down and keeps the trigger private', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0009_members_leaderboard.sql', import.meta.url), 'utf8')
    expect(sql).toMatch(/leaderboard_entries enable row level security/)
    expect(sql).not.toMatch(/create policy/i)
    expect(sql).toMatch(/revoke all on function public\.refresh_leaderboard_entry/)
    expect(sql).toMatch(/security definer\s+set search_path = public/)
  })
})

// ---- connecting YouTube and reading views ----
const KEY = Buffer.alloc(32, 7)
const CONNECT = { clientId: 'cid', clientSecret: 'secret', key: KEY, appOrigin: 'https://app.example.test', siteOrigin: 'https://site.example.test' }

// In-memory database, fake Google and a fake YouTube that answer like the real ones.
function actSetup({ entry = null, login = null, connect = CONNECT, google = {}, channel = { id: 'UCnova', handle: '@Nova.Studio', uploads: 'UUnova' }, uploads = [], views = {}, owner = null, youtubeError = null, saveError = null } = {}) {
  const state = { entry: entry ? { ...entry } : null, login: login ? { ...login } : null, saved: [], googleCalls: [], revoked: false }
  const store = {
    mine: async () => state.entry,
    channelOwner: async () => owner,
    saveEntry: async (row) => { if (saveError) throw saveError; state.saved.push(row); state.entry = { ...(state.entry || {}), ...row } },
    login: async () => state.login,
    saveLogin: async (row) => { state.login = row },
    setLoginStatus: async (_id, status) => { state.login = { ...state.login, status } },
    removeLogin: async () => { state.login = null },
  }
  const fetchImpl = async (url, init) => {
    state.googleCalls.push(String(url))
    if (String(url).includes('/revoke')) { state.revoked = true; return { ok: true, json: async () => ({}) } }
    if (String(url).includes('userinfo')) return { ok: true, json: async () => ({ sub: 'g-1', email: 'me@example.test' }) }
    const body = String(init?.body || '')
    if (body.includes('grant_type=refresh_token')) return google.refresh ? google.refresh() : { ok: true, status: 200, json: async () => ({ access_token: 'access-1' }) }
    return google.exchange ? google.exchange() : { ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'refresh-1', scope: 'openid email https://www.googleapis.com/auth/youtube.readonly' }) }
  }
  const guard = async () => { if (youtubeError) throw youtubeError }
  const deps = {
    store, connect, fetchImpl,
    youtube: {
      myChannel: async () => { await guard(); return channel },
      uploadIds: async () => uploads,
      fetchViews: async (ids) => new Map(ids.filter((id) => id in views).map((id) => [id, views[id]])),
    },
    authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null),
  }
  const post = (body, token = 'good') => handleBoardAct(new Request('https://x/api/leaderboard', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), deps)
  const callback = (query) => handleOauthCallback(new Request(`https://x/api/oauth-callback?${query}`), deps)
  return { post, callback, state }
}
const stored = (uid = ME, origin = CONNECT.siteOrigin, exp = Date.now() + 60_000) => signState({ uid, origin, exp }, KEY)
const READ = 'https://www.googleapis.com/auth/youtube.readonly'
const LOGIN = { refresh_token_enc: encrypt('refresh-1', KEY), status: 'active', scopes: `openid email ${READ}` }

describe('connecting YouTube', () => {
  it('needs sign-in, and says so plainly when the site has no Google settings', async () => {
    expect((await actSetup().post({ action: 'connect' }, 'bad')).status).toBe(401)
    const off = await actSetup({ connect: null }).post({ action: 'connect' })
    expect(off.status).toBe(503)
    expect((await off.json()).error.code).toBe('youtube_not_configured')
  })
  it('asks Google for read-only access only, with a signed state', async () => {
    const { url } = await (await actSetup().post({ action: 'connect', origin: CONNECT.appOrigin })).json()
    const u = new URL(url)
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(u.searchParams.get('scope')).toBe(`openid email ${READ}`)
    expect(u.searchParams.get('scope')).not.toMatch(/upload|force-ssl/)
    expect(u.searchParams.get('redirect_uri')).toBe(`${CONNECT.appOrigin}/api/oauth-callback`)
    expect(verifyState(u.searchParams.get('state'), KEY)).toMatchObject({ uid: ME, origin: CONNECT.appOrigin })
  })
  it('never sends the member back to a site that is not ours', async () => {
    const { url } = await (await actSetup().post({ action: 'connect', origin: 'https://evil.example' })).json()
    expect(new URL(url).searchParams.get('redirect_uri')).toBe(`${CONNECT.siteOrigin}/api/oauth-callback`)
  })
})

describe('Google sends the member back', () => {
  it('saves the login encrypted and returns to the leaderboard', async () => {
    const { callback, state } = actSetup()
    const response = await callback(`code=abc&state=${encodeURIComponent(stored())}`)
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(`${CONNECT.siteOrigin}/leaderboard?connected=youtube`)
    expect(state.login).toMatchObject({ user_id: ME, provider: 'youtube', status: 'active', account_name: 'me@example.test' })
    expect(state.login.refresh_token_enc).not.toContain('refresh-1')
    expect(decrypt(state.login.refresh_token_enc, KEY)).toBe('refresh-1')
  })
  it.each([
    ['a forged state', () => 'forged.state', 'expired'],
    ['an expired state', () => stored(ME, CONNECT.siteOrigin, Date.now() - 1), 'expired'],
  ])('refuses %s', async (_name, make, error) => {
    const { callback, state } = actSetup()
    const response = await callback(`code=abc&state=${encodeURIComponent(make())}`)
    expect(response.headers.get('location')).toContain(`connect_error=${error}`)
    expect(state.login).toBeNull()
  })
  it('handles a refusal on Google\'s screen and an unticked permission', async () => {
    expect((await actSetup().callback(`error=access_denied&state=${encodeURIComponent(stored())}`)).headers.get('location')).toContain('connect_error=denied')
    const noScope = actSetup({ google: { exchange: () => ({ ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'r', scope: 'openid email' }) }) } })
    expect((await noScope.callback(`code=abc&state=${encodeURIComponent(stored())}`)).headers.get('location')).toContain('connect_error=missing_permission')
    expect(noScope.state.login).toBeNull()
  })
  it('refuses a connection that cannot last (no refresh token and none saved)', async () => {
    const s = actSetup({ google: { exchange: () => ({ ok: true, status: 200, json: async () => ({ access_token: 'a', scope: READ }) }) } })
    expect((await s.callback(`code=abc&state=${encodeURIComponent(stored())}`)).headers.get('location')).toContain('connect_error=no_refresh_token')
  })
})

describe('refreshing views', () => {
  const linked = { public_code: 'BD766' }
  it('does nothing until YouTube is connected', async () => {
    expect(await (await actSetup({ entry: linked }).post({})).json()).toEqual({ checked: false, reason: 'no_channel' })
  })
  it('puts the most viewed recent video of the member\'s own channel on the board', async () => {
    const { post, state } = actSetup({ entry: linked, login: LOGIN, uploads: ['a', 'b', 'c'], views: { a: 10, b: 2000, c: 5 } })
    expect(await (await post({ action: 'refresh' })).json()).toMatchObject({ checked: true, views: 2000, videos: 3, handle: 'Nova.Studio' })
    expect(state.entry).toMatchObject({ channel_id: 'UCnova', top_views: 2000, top_platform: 'YouTube', top_video_id: 'b', handle: 'Nova.Studio' })
    expect(state.entry.verified_at).toBeTruthy()
  })
  it('is limited to once every two minutes', async () => {
    const { post, state } = actSetup({ entry: { ...linked, refreshed_at: new Date().toISOString() }, login: LOGIN })
    expect(await (await post({})).json()).toEqual({ checked: false, reason: 'recent' })
    expect(state.saved).toHaveLength(0)
  })
  it('asks to reconnect when Google no longer accepts the saved login', async () => {
    const s = actSetup({ entry: linked, login: LOGIN, google: { refresh: () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) }) } })
    expect(await (await s.post({})).json()).toEqual({ checked: false, reason: 'needs_reconnect' })
    expect(s.state.login.status).toBe('needs_reconnect')
    expect(await (await s.post({})).json()).toEqual({ checked: false, reason: 'needs_reconnect' })
  })
  it('treats an old upload-only login as needing a reconnect', async () => {
    const s = actSetup({ entry: linked, login: { ...LOGIN, scopes: 'openid https://www.googleapis.com/auth/youtube.upload' } })
    expect(await (await s.post({})).json()).toEqual({ checked: false, reason: 'needs_reconnect' })
  })
  it('refuses a channel another member already has, and a Google account without a channel', async () => {
    expect((await actSetup({ entry: linked, login: LOGIN, owner: 'someone-else' }).post({})).status).toBe(409)
    expect(await (await actSetup({ entry: linked, login: LOGIN, channel: null }).post({})).json()).toEqual({ checked: false, reason: 'no_channel_on_account' })
  })
  it('maps YouTube refusals and quota to clear answers without leaking details', async () => {
    const denied = actSetup({ entry: linked, login: LOGIN, youtubeError: new YouTubeError('secret detail', 'denied') })
    expect(await (await denied.post({})).json()).toEqual({ checked: false, reason: 'needs_reconnect' })
    const quota = await actSetup({ entry: linked, login: LOGIN, youtubeError: new YouTubeError('secret detail', 'quota') }).post({})
    expect(quota.status).toBe(503)
    expect(JSON.stringify(await quota.json())).not.toContain('secret detail')
  })
  it('a duplicate-channel database error becomes channel_taken', async () => {
    const s = actSetup({ entry: linked, login: LOGIN, saveError: new Error('Database request failed (409) 23505 duplicate key') })
    expect((await s.post({})).status).toBe(409)
  })
})

describe('disconnecting', () => {
  it('revokes the login at Google, deletes it, and clears the member\'s place', async () => {
    const { post, state } = actSetup({ entry: { public_code: 'X', channel_id: 'UCnova', verified_at: 'now', top_views: 5 }, login: LOGIN })
    expect((await post({ action: 'unlink' })).status).toBe(200)
    expect(state.revoked).toBe(true)
    expect(state.login).toBeNull()
    expect(state.entry).toMatchObject({ channel_id: null, verified_at: null, top_views: 0, handle: '' })
  })
})

describe('what the member sees', () => {
  it.each([
    [null, { status: 'none' }],
    [{ ...LOGIN }, { status: 'connected', handle: 'nova' }],
    [{ ...LOGIN, status: 'needs_reconnect' }, { status: 'needs_reconnect', handle: 'nova' }],
    [{ ...LOGIN, scopes: 'openid' }, { status: 'needs_reconnect', handle: 'nova' }],
  ])('channelState for %#', (login, expected) => expect(channelState({ handle: 'nova' }, login)).toEqual(expected))
})

describe('YouTube client', () => {
  const reply = (body, ok = true, status = 200) => async (url, init) => { reply.last = { url, init }; return { ok, status, json: async () => body } }
  it('sends the member\'s access token in a header, never in the URL', async () => {
    const f = reply({ items: [{ id: 'UC1', snippet: { customUrl: '@nova' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] })
    expect(await myChannel({ token: 'T0KEN', fetchImpl: f })).toEqual({ id: 'UC1', handle: '@nova', uploads: 'UU1' })
    expect(reply.last.url).not.toContain('T0KEN')
    expect(reply.last.url).toContain('mine=true')
    expect(reply.last.init.headers.Authorization).toBe('Bearer T0KEN')
  })
  it('reads uploads and views, and maps errors', async () => {
    expect(await uploadIds('UU1', { token: 't', fetchImpl: reply({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] }) })).toEqual(['a', 'b'])
    expect((await fetchViews(['a'], { token: 't', fetchImpl: reply({ items: [{ id: 'a', statistics: { viewCount: '42' } }] }) })).get('a')).toBe(42)
    expect(await myChannel({ token: 't', fetchImpl: reply({ items: [] }) })).toBeNull()
    await expect(fetchViews(['a'], { token: 't', fetchImpl: reply({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false, 403) })).rejects.toMatchObject({ kind: 'quota' })
    await expect(fetchViews(['a'], { token: 't', fetchImpl: reply({}, false, 401) })).rejects.toMatchObject({ kind: 'denied' })
  })
})

describe('saved logins are encrypted', () => {
  it('round-trips and detects tampering', () => {
    const packed = encrypt('refresh-1', KEY)
    expect(packed).not.toContain('refresh-1')
    expect(decrypt(packed, KEY)).toBe('refresh-1')
    expect(() => decrypt(packed.slice(0, -2) + 'AA', KEY)).toThrow()
  })
})

describe('migration 0013: views only from the server', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0013_youtube_views.sql', import.meta.url), 'utf8')
  it('drops the typed-views trigger and deletes no rows or tables', () => {
    expect(sql).toMatch(/drop trigger if exists workspaces_leaderboard/)
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
    expect(sql).toMatch(/add column if not exists top_video_id/)
  })
})

describe('migration 0012: handles from the profile', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0012_leaderboard_handles.sql', import.meta.url), 'utf8')
  it('only lets safe handle characters reach the public board', () => {
    expect(sql).toContain("~ '^[A-Za-z0-9._-]{2,40}$'")
    expect(sql).toMatch(/char_length\(handle\) <= 40/)
  })
  it('adds a column and replaces one function, and deletes nothing', () => {
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
    expect(sql).toMatch(/add column if not exists handle/)
  })
})
