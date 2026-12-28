// @vitest-environment node
// Tests for the creator network, using an in-memory store instead of the database.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleanBio, FOLLOW_LIMIT, handleNetworkAct, handleNetworkRead } from '../../api/_lib/network.js'

const ME = { id: 'u-me' }
const ANA = { id: 'u-ana' }
const BEN = { id: 'u-ben' }

function setup() {
  const entries = [
    { user_id: 'u-me', handle: 'me_channel', bio: '', top_views: 10, top_platform: 'YouTube', profile_public: false, verified_at: '2026-12-01', hidden: false },
    { user_id: 'u-ana', handle: 'ana', bio: 'Travel films', top_views: 500, top_platform: 'YouTube', profile_public: true, verified_at: '2026-12-01', hidden: false },
    { user_id: 'u-ben', handle: 'Ben.Codes', bio: '', top_views: 90, top_platform: 'YouTube', profile_public: true, verified_at: '2026-12-01', hidden: false },
    { user_id: 'u-private', handle: 'quiet', bio: '', top_views: 999, top_platform: 'YouTube', profile_public: false, verified_at: '2026-12-01', hidden: false },
  ]
  const follows = []
  const reports = []
  const publicRows = () => entries.filter((e) => e.profile_public && e.verified_at && !e.hidden)
  const store = {
    list: async (limit) => publicRows().sort((a, b) => b.top_views - a.top_views).slice(0, limit),
    byHandle: async (handle) => publicRows().find((e) => e.handle.toLowerCase() === handle.toLowerCase()) || null,
    byIds: async (ids) => publicRows().filter((e) => ids.includes(e.user_id)),
    mine: async (id) => entries.find((e) => e.user_id === id) || null,
    saveProfile: async (id, values) => Object.assign(entries.find((e) => e.user_id === id), values),
    followerCounts: async (ids) => new Map(ids.map((id) => [id, follows.filter((f) => f.followee === id).length])),
    followingIds: async (id) => follows.filter((f) => f.follower === id).map((f) => f.followee),
    follow: async (follower, followee) => { if (!follows.some((f) => f.follower === follower && f.followee === followee)) follows.push({ follower, followee }) },
    unfollow: async (follower, followee) => { const i = follows.findIndex((f) => f.follower === follower && f.followee === followee); if (i >= 0) follows.splice(i, 1) },
    report: async (row) => { reports.push(row) },
  }
  const as = (user) => ({ store, authenticate: async (request) => (request.headers.get('authorization') && user ? user : null) })
  return { entries, follows, reports, as }
}

const get = (query = '', token = false) => new Request(`https://x.test/api/network${query}`, { headers: token ? { authorization: 'Bearer t' } : {} })
const post = (body, token = true) => new Request('https://x.test/api/network', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer t' } : {}) }, body: JSON.stringify(body) })

describe('reading the network', () => {
  it('lists only public, verified profiles, most viewed first, with public fields only', async () => {
    const { as } = setup()
    const res = await handleNetworkRead(get(), as(null))
    const { creators } = await res.json()
    expect(creators.map((c) => c.handle)).toEqual(['ana', 'Ben.Codes'])
    expect(Object.keys(creators[0]).sort()).toEqual(['bio', 'followers', 'following', 'handle', 'name', 'platform', 'views'])
    expect(res.headers.get('cache-control')).toContain('s-maxage')
  })

  it('opens one profile by handle (any letter case, with or without @) and hides private ones', async () => {
    const { as } = setup()
    expect((await (await handleNetworkRead(get('?handle=%40BEN.codes'), as(null))).json()).creator.handle).toBe('Ben.Codes')
    expect((await handleNetworkRead(get('?handle=quiet'), as(null))).status).toBe(404)
    expect((await handleNetworkRead(get('?handle=nobody'), as(null))).status).toBe(404)
  })

  it('shows follower counts and whether the viewer follows', async () => {
    const { as, follows } = setup()
    follows.push({ follower: 'u-me', followee: 'u-ana' }, { follower: 'u-ben', followee: 'u-ana' })
    const { creators } = await (await handleNetworkRead(get('', true), as(ME))).json()
    expect(creators[0]).toMatchObject({ handle: 'ana', followers: 2, following: true })
    expect(creators[1]).toMatchObject({ handle: 'Ben.Codes', followers: 0, following: false })
  })

  it('lists the people the member follows, and needs sign-in for that and for own settings', async () => {
    const { as, follows } = setup()
    follows.push({ follower: 'u-me', followee: 'u-ben' })
    const { creators } = await (await handleNetworkRead(get('?view=following', true), as(ME))).json()
    expect(creators.map((c) => c.handle)).toEqual(['Ben.Codes'])
    expect((await handleNetworkRead(get('?view=following'), as(null))).status).toBe(401)
    expect((await handleNetworkRead(get('?view=me'), as(null))).status).toBe(401)
  })

  it('returns the member\'s own profile settings', async () => {
    const { as } = setup()
    const me = await (await handleNetworkRead(get('?view=me', true), as(ME))).json()
    expect(me).toEqual({ verified: true, handle: 'me_channel', bio: '', public: false })
  })
})

describe('saving a profile', () => {
  it('saves a bio and switches the profile on for a verified member', async () => {
    const { as, entries } = setup()
    const res = await handleNetworkAct(post({ action: 'saveProfile', bio: '  Coding   journey  ', public: true }), as(ME))
    expect(res.status).toBe(200)
    expect(entries[0]).toMatchObject({ bio: 'Coding journey', profile_public: true })
  })

  it('does not let a member without a verified channel go public', async () => {
    const { as, entries } = setup()
    entries[0].verified_at = null
    const res = await handleNetworkAct(post({ action: 'saveProfile', bio: 'Hi', public: true }), as(ME))
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('channel_needed')
    expect(entries[0].profile_public).toBe(false)
  })

  it('rejects links and long bios', () => {
    expect(cleanBio('see https://spam.example').error).toBeTruthy()
    expect(cleanBio('visit mysite.com now').error).toBeTruthy()
    expect(cleanBio('x'.repeat(161)).error).toBeTruthy()
    expect(cleanBio('Plain text with a version 2.0 note').text).toBe('Plain text with a version 2.0 note')
  })

  it('needs sign-in', async () => {
    const { as } = setup()
    expect((await handleNetworkAct(post({ action: 'saveProfile' }, false), as(null))).status).toBe(401)
  })
})

describe('following and reporting', () => {
  it('follows and unfollows, and doing it twice changes nothing', async () => {
    const { as, follows } = setup()
    await handleNetworkAct(post({ action: 'follow', handle: 'ana' }), as(ME))
    await handleNetworkAct(post({ action: 'follow', handle: '@ANA' }), as(ME))
    expect(follows).toEqual([{ follower: 'u-me', followee: 'u-ana' }])
    await handleNetworkAct(post({ action: 'unfollow', handle: 'ana' }), as(ME))
    expect(follows).toEqual([])
  })

  it('does not follow or report yourself, or a profile that is not public', async () => {
    const { as, entries } = setup()
    entries[0].profile_public = true
    expect((await handleNetworkAct(post({ action: 'follow', handle: 'me_channel' }), as(ME))).status).toBe(400)
    expect((await handleNetworkAct(post({ action: 'report', handle: 'me_channel' }), as(ME))).status).toBe(400)
    expect((await handleNetworkAct(post({ action: 'follow', handle: 'quiet' }), as(ME))).status).toBe(404)
  })

  it('stops at the follow limit', async () => {
    const { as, follows } = setup()
    for (let i = 0; i < FOLLOW_LIMIT; i += 1) follows.push({ follower: 'u-me', followee: `other-${i}` })
    const res = await handleNetworkAct(post({ action: 'follow', handle: 'ana' }), as(ME))
    expect((await res.json()).error.code).toBe('follow_limit')
  })

  it('records a report with a cleaned, shortened reason', async () => {
    const { as, reports } = setup()
    const res = await handleNetworkAct(post({ action: 'report', handle: 'ben.codes', reason: `  spam\n${'x'.repeat(300)}` }), as(ME))
    expect(res.status).toBe(200)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ reporter_id: 'u-me', target_id: 'u-ben' })
    expect(reports[0].reason.length).toBeLessThanOrEqual(200)
    expect(reports[0].reason).not.toContain('\n')
  })

  it('rejects unknown actions', async () => {
    const { as } = setup()
    expect((await handleNetworkAct(post({ action: 'delete-everything' }), as(ME))).status).toBe(400)
    expect(BEN.id).toBe('u-ben')
    expect(ANA.id).toBe('u-ana')
  })
})

describe('migration 0017', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0017_creator_network.sql', import.meta.url), 'utf8')
  it('only adds, keeps the tables private and deletes nothing', () => {
    expect(sql).toMatch(/profile_public boolean not null default false/)
    expect(sql).toMatch(/alter table public\.creator_follows enable row level security/)
    expect(sql).toMatch(/alter table public\.creator_reports enable row level security/)
    expect(sql).not.toMatch(/drop\s+(table|column)|delete\s+from|truncate/i)
    expect(sql).not.toMatch(/create policy/i)
  })
})
