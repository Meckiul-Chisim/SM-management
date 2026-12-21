// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BOARD_SIZE, handleBoardChange, handleBoardRead, nameProblem, publicCode } from './_lib/leaderboard.js'

const ME = '11111111-1111-4111-8111-111111111111'
const row = (code, views, over = {}) => ({ public_code: code, display_name: '', hidden: false, top_views: views, top_platform: 'YouTube', ...over })

function setup(entries = [], mine = null) {
  const saved = []
  const store = {
    top: async (limit) => entries.filter((e) => !e.hidden && e.top_views > 0).sort((a, b) => b.top_views - a.top_views).slice(0, limit),
    mine: async () => mine,
    countAbove: async (views) => entries.filter((e) => !e.hidden && e.top_views > views).length,
    saveSettings: async (userId, settings) => { saved.push({ userId, ...settings }) },
  }
  const deps = { store, authenticate: async (req) => (req.headers.get('authorization') === 'Bearer good' ? { id: ME } : null) }
  const get = (token) => handleBoardRead(new Request('https://x/api/leaderboard', { headers: token ? { authorization: `Bearer ${token}` } : {} }), deps)
  const post = (body, token = 'good') => handleBoardChange(new Request('https://x/api/leaderboard', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }), deps)
  return { get, post, saved }
}

describe('public board', () => {
  it('needs no sign-in and shows only public fields, highest views first', async () => {
    const { get } = setup([row('AAAAA', 500), row('BBBBB', 9000, { display_name: 'Nova' }), row('CCCCC', 0), row('DDDDD', 70000, { hidden: true })])
    const response = await get()
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage')
    const body = await response.json()
    expect(body.entries).toEqual([
      { rank: 1, code: 'BBBBB', name: 'Nova', views: 9000, platform: 'YouTube' },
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
    const mine = row('BD766', 800, { display_name: 'Me' })
    const { get } = setup([row('AAAAA', 5000), mine, row('CCCCC', 100)], mine)
    const response = await get('good')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect((await response.json()).me).toEqual({ code: 'BD766', displayName: 'Me', hidden: false, views: 800, platform: 'YouTube', rank: 2 })
  })
  it('gives a member without an entry yet their code and no rank; a bad token is treated as anonymous', async () => {
    const { get } = setup([row('AAAAA', 5000)], null)
    expect((await (await get('good')).json()).me).toMatchObject({ code: publicCode(ME), views: 0, rank: null, hidden: false })
    expect((await (await get('bad')).json()).me).toBeUndefined()
  })
  it('hides a hidden member\'s rank', async () => {
    const mine = row('BD766', 800, { hidden: true })
    const { get } = setup([row('AAAAA', 5000)], mine)
    expect((await (await get('good')).json()).me).toMatchObject({ hidden: true, rank: null })
  })
})

describe('listing settings', () => {
  it('requires sign-in', async () => {
    const { post, saved } = setup()
    expect((await post({ displayName: 'Nova', hidden: false }, 'bad')).status).toBe(401)
    expect(saved).toEqual([])
  })
  it('saves a clean name and the hide switch for the signed-in member only', async () => {
    const { post, saved } = setup()
    expect((await post({ displayName: '  Nova Studio ', hidden: true })).status).toBe(200)
    expect(saved).toEqual([{ userId: ME, displayName: 'Nova Studio', hidden: true }])
    expect((await post({ displayName: '', hidden: false })).status).toBe(200)
  })
  it('rejects names with contact details, links, odd lengths and missing switch', async () => {
    const { post, saved } = setup()
    for (const displayName of ['a@b.com', 'my site.com', 'https://x.y', 'www.spam', 'x', 'n'.repeat(41), 'bad\u0007name']) {
      expect((await post({ displayName, hidden: false })).status, displayName).toBe(400)
    }
    expect((await post({ displayName: 'Nova' })).status).toBe(400)
    expect(saved).toEqual([])
  })
  it('allows ordinary names', () => {
    for (const name of ['', 'Nova', 'Ravi K.', 'The Daily Cook', 'Ana-Lucía 22']) expect(nameProblem(name), name).toBe('')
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
