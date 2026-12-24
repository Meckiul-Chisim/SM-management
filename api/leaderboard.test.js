// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { YouTubeError, fetchChannelHandles, fetchVideos } from './_lib/youtube.js'
import { BOARD_SIZE, handleBoardRead, handleBoardRefresh, publicCode } from './_lib/leaderboard.js'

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
    expect((await response.json()).me).toEqual({ code: 'BD766', name: '@me_creator', views: 800, platform: 'YouTube', rank: 2 })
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

function refreshSetup({ workspace, videos = new Map(), handles = new Map(), entry = null, youtube = true, fail } = {}) {
  const saved = []
  const deps = {
    store: { mine: async () => entry, workspaceOf: async () => workspace, saveEntry: async (r) => saved.push(r) },
    authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null),
    youtube: youtube ? { fetchVideos: async () => { if (fail) throw fail; return videos }, fetchChannelHandles: async () => handles } : null,
  }
  const post = (token = 'good') => handleBoardRefresh(new Request('https://x/api/leaderboard', { method: 'POST', headers: { authorization: `Bearer ${token}` } }), deps)
  return { post, saved }
}
const ws = (urls, handle = '@nova.studio') => ({
  posts: urls.map((videoUrl, i) => ({ id: `p${i}`, videoUrl, views: 99999999 })),
  brands: [{ id: 'b', accounts: [{ platform: 'YouTube', handle }, { platform: 'Instagram', handle: 'other' }] }],
})
const A = 'https://www.youtube.com/watch?v=aaaaaaaaaaa'
const B = 'https://youtu.be/bbbbbbbbbbb'

describe('refresh from YouTube', () => {
  it('needs sign-in and a configured key', async () => {
    expect((await refreshSetup({ workspace: ws([A]) }).post('bad')).status).toBe(401)
    const off = await refreshSetup({ workspace: ws([A]), youtube: false }).post()
    expect(off.status).toBe(503)
    expect((await off.json()).error.code).toBe('youtube_not_configured')
  })
  it('keeps the best matching video and ignores typed views entirely', async () => {
    const videos = new Map([['aaaaaaaaaaa', { views: 1200, channelId: 'c1' }], ['bbbbbbbbbbb', { views: 90000, channelId: 'c1' }]])
    const { post, saved } = refreshSetup({ workspace: ws([A, B]), videos, handles: new Map([['c1', '@Nova.Studio']]) })
    const body = await (await post()).json()
    expect(body).toMatchObject({ checked: true, linked: 2, matched: 1, views: 90000, handle: 'Nova.Studio' })
    expect(saved[0]).toMatchObject({ user_id: ME, top_views: 90000, top_platform: 'YouTube', handle: 'Nova.Studio', top_video_id: 'bbbbbbbbbbb' })
  })
  it('does not count a video from a channel that is not the saved handle', async () => {
    const videos = new Map([['aaaaaaaaaaa', { views: 5_000_000, channelId: 'c2' }]])
    const { post, saved } = refreshSetup({ workspace: ws([A]), videos, handles: new Map([['c2', '@someone_else']]) })
    const body = await (await post()).json()
    expect(body).toMatchObject({ matched: 0, views: 0, problems: [{ videoId: 'aaaaaaaaaaa', reason: 'handle_mismatch', channelHandle: 'someone_else' }] })
    expect(saved[0]).toMatchObject({ top_views: 0, top_platform: '', handle: '' })
  })
  it('reports missing videos and a missing saved handle', async () => {
    const { post } = refreshSetup({ workspace: { posts: [{ videoUrl: A }], brands: [] } })
    const body = await (await post()).json()
    expect(body).toMatchObject({ linked: 1, savedHandle: false, matched: 0, problems: [{ reason: 'not_found' }] })
  })
  it('ignores posts without a valid YouTube link', async () => {
    const { post } = refreshSetup({ workspace: ws(['https://evil.example/watch?v=aaaaaaaaaaa', 'nope']) })
    expect((await (await post()).json()).linked).toBe(0)
  })
  it('is limited to one refresh every two minutes', async () => {
    const { post, saved } = refreshSetup({ workspace: ws([A]), entry: { public_code: 'BD766', refreshed_at: new Date().toISOString() } })
    expect(await (await post()).json()).toEqual({ checked: false, reason: 'recent' })
    expect(saved).toHaveLength(0)
  })
  it('answers 503 when YouTube fails, without leaking details', async () => {
    const { post } = refreshSetup({ workspace: ws([A]), fail: new YouTubeError('secret detail', 'quota') })
    const response = await post()
    expect(response.status).toBe(503)
    expect(JSON.stringify(await response.json())).not.toContain('secret detail')
  })
})

describe('YouTube client', () => {
  const reply = (body, ok = true, status = 200) => async (url, init) => { reply.last = { url, init }; return { ok, status, json: async () => body } }
  it('sends the key in a header, never in the URL, and reads views and channel', async () => {
    const f = reply({ items: [{ id: 'aaaaaaaaaaa', statistics: { viewCount: '42' }, snippet: { channelId: 'c1' } }] })
    const map = await fetchVideos(['aaaaaaaaaaa'], { key: 'K', fetchImpl: f })
    expect(map.get('aaaaaaaaaaa')).toEqual({ views: 42, channelId: 'c1' })
    expect(reply.last.url).not.toContain('K')
    expect(reply.last.init.headers['x-goog-api-key']).toBe('K')
  })
  it('reads channel handles and maps quota errors', async () => {
    const handles = await fetchChannelHandles(['c1'], { key: 'K', fetchImpl: reply({ items: [{ id: 'c1', snippet: { customUrl: '@nova' } }] }) })
    expect(handles.get('c1')).toBe('@nova')
    await expect(fetchVideos(['a'], { key: 'K', fetchImpl: reply({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false, 403) })).rejects.toMatchObject({ kind: 'quota' })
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
