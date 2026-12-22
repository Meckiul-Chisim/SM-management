// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BOARD_SIZE, handleBoardRead, publicCode } from './_lib/leaderboard.js'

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
