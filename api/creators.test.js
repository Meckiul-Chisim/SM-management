// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { MANUAL_MIN_GAP_MS, MAX_TRACKED, REFRESH_AFTER_MS, createYouTubeClient, handleCreatorsChange, handleCreatorsRead, parseHandle, readCount } from './_lib/creators.js'

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const T0 = Date.parse('2026-12-20T00:00:00Z')

// An in-memory copy of the two tables, answering the same questions as the real store.
function memoryStore() {
  const state = { creators: [], snapshots: [], nextId: 1 }
  const uuid = () => `00000000-0000-4000-8000-${String(state.nextId++).padStart(12, '0')}`
  return {
    state,
    list: async (userId) => state.creators.filter((c) => c.user_id === userId),
    get: async (userId, id) => state.creators.find((c) => c.user_id === userId && c.id === id) || null,
    snapshotsSince: async (ids, since) => state.snapshots.filter((s) => ids.includes(s.creator_id) && s.taken_at >= since).sort((a, b) => a.taken_at.localeCompare(b.taken_at)),
    insertCreator: async (row) => { const created = { id: uuid(), ...row }; state.creators.push(created); return created },
    updateCreator: async (userId, id, values) => { Object.assign(state.creators.find((c) => c.user_id === userId && c.id === id), values) },
    addSnapshot: async (row) => { state.snapshots.push(row) },
    lastSnapshotAt: async (id) => state.snapshots.filter((s) => s.creator_id === id).map((s) => s.taken_at).sort().at(-1) || null,
    removeCreator: async (userId, id) => { state.creators = state.creators.filter((c) => !(c.user_id === userId && c.id === id)) },
  }
}

const channel = (over = {}) => ({ externalId: 'UC1', name: 'Alpha', handle: 'alpha', audience: 1000, views: 50000, videos: 20, ...over })

function setup({ youtube = 'default', now = T0 } = {}) {
  const store = memoryStore()
  const clock = { now }
  const yt = youtube === 'default'
    ? { byHandle: vi.fn(async (h) => (h === 'alpha' ? channel() : null)), byIds: vi.fn(async (ids) => new Map(ids.map((id) => [id, channel({ externalId: id, audience: 1500, views: 60000 })]))) }
    : youtube
  const deps = { store, youtube: yt, now: () => clock.now, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: USER } : req.headers.get('authorization') === 'Bearer other' ? { id: OTHER } : null) }
  const post = (body, token = 'good') => handleCreatorsChange(new Request('https://x/api/creators', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), deps)
  const get = (token = 'good') => handleCreatorsRead(new Request('https://x/api/creators', { headers: token ? { authorization: `Bearer ${token}` } : {} }), deps)
  return { deps, store, clock, post, get, yt }
}

describe('handle and number parsing', () => {
  it('cleans handles and links', () => {
    expect(parseHandle('youtube', '@MrBeast')).toBe('mrbeast')
    expect(parseHandle('youtube', 'https://www.youtube.com/@Some.Name?si=1')).toBe('some.name')
    expect(parseHandle('instagram', 'https://instagram.com/the_user/')).toBe('the_user')
    expect(parseHandle('youtube', 'ab')).toBe('')
    expect(parseHandle('instagram', 'has space')).toBe('')
    expect(parseHandle('youtube', 42)).toBe('')
  })
  it('accepts only whole, sensible counts', () => {
    expect(readCount('12,400')).toBe(12400)
    expect(readCount(0)).toBe(0)
    for (const bad of [-1, 1.5, 'abc', 3e9, null, '']) expect(readCount(bad)).toBe(null)
  })
})

describe('sign-in and ownership', () => {
  it('refuses everything without a valid sign-in', async () => {
    const { get, post } = setup()
    expect((await get(null)).status).toBe(401)
    expect((await post({ action: 'refresh' }, 'bad')).status).toBe(401)
  })
  it('never shows or changes another person\'s creators', async () => {
    const { post, get } = setup()
    const created = await (await post({ action: 'add', platform: 'youtube', handle: '@alpha' })).json()
    expect((await (await get('other')).json()).creators).toEqual([])
    expect((await post({ action: 'remove', creatorId: created.creator.id }, 'other')).status).toBe(404)
    expect((await post({ action: 'record', creatorId: created.creator.id, followers: 5 }, 'other')).status).toBe(404)
    expect((await (await get()).json()).creators).toHaveLength(1)
  })
})

describe('adding creators', () => {
  it('adds a YouTube channel from its public numbers and records a first reading', async () => {
    const { post, store } = setup()
    const response = await post({ action: 'add', platform: 'youtube', handle: '@Alpha' })
    expect(response.status).toBe(201)
    const { creator } = await response.json()
    expect(creator).toMatchObject({ platform: 'youtube', handle: 'alpha', name: 'Alpha', source: 'api', audience: 1000, views: 50000 })
    expect(store.state.snapshots).toHaveLength(1)
  })
  it('says so when the channel does not exist or YouTube is not set up', async () => {
    const a = setup()
    expect((await a.post({ action: 'add', platform: 'youtube', handle: '@nobody1' })).status).toBe(404)
    const b = setup({ youtube: null })
    const response = await b.post({ action: 'add', platform: 'youtube', handle: '@alpha' })
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('youtube_not_configured')
    expect((await (await b.get()).json()).youtubeConfigured).toBe(false)
  })
  it('reports a quota problem without leaking details', async () => {
    const boom = Object.assign(new Error('YouTube request failed (403)'), { code: 'quota' })
    const { post } = setup({ youtube: { byHandle: async () => { throw boom } } })
    const response = await post({ action: 'add', platform: 'youtube', handle: '@alpha' })
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('youtube_busy')
  })
  it('adds an Instagram creator from typed numbers, marked as manual', async () => {
    const { post } = setup({ youtube: null })
    const { creator } = await (await post({ action: 'add', platform: 'instagram', handle: '@the_user', followers: '12,400', name: 'The User' })).json()
    expect(creator).toMatchObject({ platform: 'instagram', source: 'manual', audience: 12400, views: null, name: 'The User' })
    expect((await post({ action: 'add', platform: 'instagram', handle: '@other_one' })).status).toBe(400)
  })
  it('rejects bad input, duplicates and going over the limit', async () => {
    const { post, store } = setup()
    expect((await post({ action: 'add', platform: 'tiktok', handle: '@a' })).status).toBe(400)
    expect((await post({ action: 'add', platform: 'youtube', handle: '!' })).status).toBe(400)
    expect((await post({ action: 'nope' })).status).toBe(400)
    await post({ action: 'add', platform: 'youtube', handle: '@alpha' })
    expect((await post({ action: 'add', platform: 'youtube', handle: '@alpha' })).status).toBe(409)
    store.state.creators = Array.from({ length: MAX_TRACKED }, (_, i) => ({ id: `c${i}`, user_id: USER, platform: 'instagram', handle: `h${i}`, source: 'manual' }))
    expect((await post({ action: 'add', platform: 'instagram', handle: '@one_more', followers: 1 })).status).toBe(409)
  })
})

describe('refreshing and recording', () => {
  it('refreshes only creators whose numbers are old, in one YouTube call', async () => {
    const { post, get, clock, yt } = setup()
    await post({ action: 'add', platform: 'youtube', handle: '@alpha' })
    expect(await (await post({ action: 'refresh' })).json()).toEqual({ refreshed: 0, skipped: 1 })
    expect(yt.byIds).not.toHaveBeenCalled()
    clock.now += REFRESH_AFTER_MS + 1000
    expect(await (await post({ action: 'refresh' })).json()).toEqual({ refreshed: 1, skipped: 0 })
    expect(yt.byIds).toHaveBeenCalledTimes(1)
    const [row] = (await (await get()).json()).creators
    expect(row.audience).toBe(1500)
    expect(row.growth).toMatchObject({ audience: 500, views: 10000 })
  })
  it('lets the person update typed numbers, but not more than once a minute', async () => {
    const { post, get, clock } = setup({ youtube: null })
    const { creator } = await (await post({ action: 'add', platform: 'instagram', handle: '@the_user', followers: 100 })).json()
    expect((await post({ action: 'record', creatorId: creator.id, followers: 150 })).status).toBe(429)
    clock.now += MANUAL_MIN_GAP_MS + 1
    expect((await post({ action: 'record', creatorId: creator.id, followers: 150 })).status).toBe(200)
    const [row] = (await (await get()).json()).creators
    expect(row).toMatchObject({ audience: 150, growth: { audience: 50 } })
  })
  it('does not let typed numbers overwrite an automatic creator', async () => {
    const { post } = setup()
    const { creator } = await (await post({ action: 'add', platform: 'youtube', handle: '@alpha' })).json()
    expect((await post({ action: 'record', creatorId: creator.id, followers: 9 })).status).toBe(400)
  })
  it('removes a creator and their history', async () => {
    const { post, get } = setup()
    const { creator } = await (await post({ action: 'add', platform: 'youtube', handle: '@alpha' })).json()
    expect((await post({ action: 'remove', creatorId: creator.id })).status).toBe(200)
    expect((await (await get()).json()).creators).toEqual([])
    expect((await post({ action: 'remove', creatorId: 'not-an-id' })).status).toBe(400)
  })
})

describe('YouTube client', () => {
  it('sends the key in a header, never in the address, and reads hidden counts', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ items: [{ id: 'UC9', snippet: { title: 'Name', customUrl: '@Name' }, statistics: { hiddenSubscriberCount: true, subscriberCount: '5', viewCount: '100', videoCount: '3' } }] })))
    const client = createYouTubeClient({ apiKey: 'SECRET', fetchImpl })
    expect(await client.byHandle('name')).toMatchObject({ externalId: 'UC9', handle: 'name', audience: null, views: 100, videos: 3 })
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).not.toContain('SECRET')
    expect(init.headers['x-goog-api-key']).toBe('SECRET')
  })
  it('turns quota errors into a code and does not include the key in the message', async () => {
    const client = createYouTubeClient({ apiKey: 'SECRET', fetchImpl: async () => new Response('{}', { status: 403 }) })
    await expect(client.byHandle('name')).rejects.toMatchObject({ code: 'quota', message: expect.not.stringContaining('SECRET') })
  })
})

describe('database migration', () => {
  it('keeps the per-person cap in step with the server code and locks the tables down', () => {
    const sql = readFileSync(new URL('../supabase/migrations/0008_creator_leaderboard.sql', import.meta.url), 'utf8')
    expect(sql).toContain(`>= ${MAX_TRACKED} then`)
    expect(sql).toMatch(/tracked_creators enable row level security/)
    expect(sql).toMatch(/creator_snapshots enable row level security/)
    expect(sql).not.toMatch(/create policy/i)
  })
})
