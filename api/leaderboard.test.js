// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { YouTubeError, channelByHandle, channelById, fetchViews, uploadIds } from './_lib/youtube.js'
import { BOARD_SIZE, handleBoardRead, handleBoardAct, publicCode } from './_lib/leaderboard.js'

const ME = '11111111-1111-4111-8111-111111111111'
const row = (code, views, over = {}) => ({ public_code: code, handle: '', hidden: false, top_views: views, top_platform: 'YouTube', ...over })

function setup(entries = [], mine = null) {
  const store = {
    top: async (limit) => entries.filter((e) => !e.hidden && e.top_views > 0).sort((a, b) => b.top_views - a.top_views).slice(0, limit),
    mine: async () => mine,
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
    const sql = readFileSync(new URL('../supabase/migrations/0009_members_leaderboard.sql', import.meta.url), 'utf8')
    expect(sql).toMatch(/leaderboard_entries enable row level security/)
    expect(sql).not.toMatch(/create policy/i)
    expect(sql).toMatch(/revoke all on function public\.refresh_leaderboard_entry/)
    expect(sql).toMatch(/security definer\s+set search_path = public/)
  })
})

// An in-memory store and a fake YouTube that answer like the real ones.
function actSetup({ entry = null, channels = {}, uploads = {}, views = {}, owners = {}, youtube = true, fail } = {}) {
  const state = { entry: entry ? { ...entry } : null, saved: [] }
  const store = {
    mine: async () => state.entry,
    channelOwner: async (id) => owners[id] || null,
    saveEntry: async (row) => { state.saved.push(row); state.entry = { ...(state.entry || {}), ...row } },
  }
  const byId = (id) => Object.values(channels).find((c) => c.id === id) || null
  const yt = youtube ? {
    channelByHandle: async (h) => { if (fail) throw fail; return channels[h.toLowerCase()] || null },
    channelById: async (id) => { if (fail) throw fail; return byId(id) },
    uploadIds: async (playlist) => uploads[playlist] || [],
    fetchViews: async (ids) => new Map(ids.filter((id) => id in views).map((id) => [id, views[id]])),
  } : null
  const deps = { store, youtube: yt, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null) }
  const post = (body, token = 'good') => handleBoardAct(new Request('https://x/api/leaderboard', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), deps)
  return { post, state }
}
const NOVA = { id: 'UCnova', handle: '@Nova.Studio', description: 'Welcome to my channel', uploads: 'UUnova' }

describe('linking a channel', () => {
  it('needs sign-in and a configured key', async () => {
    expect((await actSetup({ channels: { 'nova.studio': NOVA } }).post({ action: 'start', handle: '@nova.studio' }, 'bad')).status).toBe(401)
    const off = await actSetup({ youtube: false }).post({ action: 'start', handle: '@nova.studio' })
    expect(off.status).toBe(503)
    expect((await off.json()).error.code).toBe('youtube_not_configured')
  })
  it('start looks the channel up and hands out a code, reading handles from links too', async () => {
    const { post, state } = actSetup({ channels: { 'nova.studio': NOVA } })
    const body = await (await post({ action: 'start', handle: 'https://www.youtube.com/@Nova.Studio' })).json()
    expect(body.channel).toMatchObject({ status: 'pending', handle: 'Nova.Studio' })
    expect(body.channel.code).toMatch(/^tsoma-[0-9a-f]{8}$/)
    expect(state.entry).toMatchObject({ pending_channel_id: 'UCnova', verify_code: body.channel.code })
    expect(state.entry.verified_at).toBeUndefined()
  })
  it('rejects bad handles, unknown channels and channels another member already proved', async () => {
    const s = actSetup({ channels: { 'nova.studio': NOVA }, owners: { UCnova: 'someone-else' } })
    expect((await s.post({ action: 'start', handle: 'a b!' })).status).toBe(400)
    expect((await s.post({ action: 'start', handle: '@nobody' })).status).toBe(404)
    const taken = await s.post({ action: 'start', handle: '@nova.studio' })
    expect(taken.status).toBe(409)
  })
  it('verify fails until the code is in the description, then links the channel and reads views', async () => {
    const code = 'tsoma-0a1b2c3d'
    const entry = { public_code: 'BD766', pending_channel_id: 'UCnova', pending_handle: 'Nova.Studio', verify_code: code }
    const none = actSetup({ entry, channels: { 'nova.studio': NOVA } })
    expect(await (await none.post({ action: 'verify' })).json()).toEqual({ verified: false, reason: 'code_not_found' })
    expect(none.state.entry.verified_at).toBeUndefined()

    const ok = actSetup({
      entry,
      channels: { 'nova.studio': { ...NOVA, description: `Hello ${code.toUpperCase()} bye` } },
      uploads: { UUnova: ['v1', 'v2', 'v3'] },
      views: { v1: 1200, v2: 90000, v3: 5 },
    })
    const body = await (await ok.post({ action: 'verify' })).json()
    expect(body).toMatchObject({ verified: true, views: 90000, videos: 3, handle: 'Nova.Studio' })
    expect(ok.state.entry).toMatchObject({ channel_id: 'UCnova', top_views: 90000, top_platform: 'YouTube', top_video_id: 'v2', pending_channel_id: null, verify_code: '' })
    expect(ok.state.entry.verified_at).toBeTruthy()
  })
  it('verify without start, and a rate limit on checks', async () => {
    expect((await actSetup({ entry: { public_code: 'X' } }).post({ action: 'verify' })).status).toBe(400)
    const fast = actSetup({ entry: { public_code: 'X', pending_channel_id: 'UCnova', verify_code: 'c', checked_at: new Date().toISOString() }, channels: { n: NOVA } })
    expect((await fast.post({ action: 'verify' })).status).toBe(429)
  })
  it('unlink clears the channel and the views', async () => {
    const { post, state } = actSetup({ entry: { public_code: 'X', channel_id: 'UCnova', verified_at: 'now', top_views: 5 } })
    expect((await post({ action: 'unlink' })).status).toBe(200)
    expect(state.entry).toMatchObject({ channel_id: null, verified_at: null, top_views: 0, handle: '' })
  })
})

describe('refreshing views', () => {
  const linked = { public_code: 'BD766', channel_id: 'UCnova', verified_at: '2026-12-25T00:00:00Z', handle: 'Nova.Studio' }
  it('does nothing without a linked channel', async () => {
    expect(await (await actSetup({ entry: { public_code: 'X' } }).post({})).json()).toEqual({ checked: false, reason: 'no_channel' })
  })
  it('keeps only the most viewed recent video of the linked channel', async () => {
    const { post, state } = actSetup({ entry: linked, channels: { n: NOVA }, uploads: { UUnova: ['a', 'b'] }, views: { a: 10, b: 20 } })
    expect(await (await post({ action: 'refresh' })).json()).toMatchObject({ checked: true, views: 20 })
    expect(state.entry).toMatchObject({ top_views: 20, top_video_id: 'b' })
  })
  it('is limited to once every two minutes', async () => {
    const { post, state } = actSetup({ entry: { ...linked, refreshed_at: new Date().toISOString() }, channels: { n: NOVA } })
    expect(await (await post({})).json()).toEqual({ checked: false, reason: 'recent' })
    expect(state.saved).toHaveLength(0)
  })
  it('answers 503 when YouTube fails, without leaking details', async () => {
    const { post } = actSetup({ entry: linked, channels: { n: NOVA }, fail: new YouTubeError('secret detail', 'quota') })
    const response = await post({})
    expect(response.status).toBe(503)
    expect(JSON.stringify(await response.json())).not.toContain('secret detail')
  })
  it('a duplicate-channel database error becomes channel_taken', async () => {
    const entry = { public_code: 'X', pending_channel_id: 'UCnova', pending_handle: 'n', verify_code: 'tsoma-aaaaaaaa' }
    const s = actSetup({ entry, channels: { n: { ...NOVA, description: 'tsoma-aaaaaaaa' } } })
    const deps = {
      store: { mine: async () => entry, channelOwner: async () => null, saveEntry: async () => { throw new Error('Database request failed (409) 23505 duplicate key') } },
      youtube: { channelById: async () => ({ ...NOVA, description: 'tsoma-aaaaaaaa' }) },
      authenticate: async () => ({ id: ME }),
    }
    const response = await handleBoardAct(new Request('https://x/api/leaderboard', { method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify({ action: 'verify' }) }), deps)
    expect(response.status).toBe(409)
    expect(s.state.saved).toEqual([])
  })
})

describe('YouTube client', () => {
  const reply = (body, ok = true, status = 200) => async (url, init) => { reply.last = { url, init }; return { ok, status, json: async () => body } }
  it('sends the key in a header, never in the URL', async () => {
    const f = reply({ items: [{ id: 'UC1', snippet: { customUrl: '@nova', description: 'd' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] })
    expect(await channelByHandle('nova', { key: 'K', fetchImpl: f })).toEqual({ id: 'UC1', handle: '@nova', description: 'd', uploads: 'UU1' })
    expect(reply.last.url).not.toContain('K')
    expect(reply.last.url).toContain('forHandle=%40nova')
    expect(reply.last.init.headers['x-goog-api-key']).toBe('K')
  })
  it('reads uploads and views, and maps quota errors', async () => {
    expect(await uploadIds('UU1', { key: 'K', fetchImpl: reply({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] }) })).toEqual(['a', 'b'])
    const map = await fetchViews(['a'], { key: 'K', fetchImpl: reply({ items: [{ id: 'a', statistics: { viewCount: '42' } }] }) })
    expect(map.get('a')).toBe(42)
    expect(await channelById('x', { key: 'K', fetchImpl: reply({ items: [] }) })).toBeNull()
    await expect(fetchViews(['a'], { key: 'K', fetchImpl: reply({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false, 403) })).rejects.toMatchObject({ kind: 'quota' })
  })
})

describe('migration 0016: verified channel', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0016_verified_youtube_channel.sql', import.meta.url), 'utf8')
  it('only adds columns and a unique index, so one member owns one channel', () => {
    expect(sql).toMatch(/create unique index if not exists leaderboard_entries_channel_unique[\s\S]*where verified_at is not null/)
    expect(sql).not.toMatch(/drop |delete from|truncate/i)
  })
})

describe('migration 0013: views only from the server', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0013_youtube_views.sql', import.meta.url), 'utf8')
  it('drops the typed-views trigger and deletes no rows or tables', () => {
    expect(sql).toMatch(/drop trigger if exists workspaces_leaderboard/)
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
    expect(sql).toMatch(/add column if not exists top_video_id/)
  })
})

describe('migration 0012: handles from the profile', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0012_leaderboard_handles.sql', import.meta.url), 'utf8')
  it('only lets safe handle characters reach the public board', () => {
    expect(sql).toContain("~ '^[A-Za-z0-9._-]{2,40}$'")
    expect(sql).toMatch(/char_length\(handle\) <= 40/)
  })
  it('adds a column and replaces one function, and deletes nothing', () => {
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
    expect(sql).toMatch(/add column if not exists handle/)
  })
})
