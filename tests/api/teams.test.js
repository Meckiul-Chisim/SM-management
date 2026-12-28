// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLAN_ORDER, PLANS } from '../../src/config/plans.js'
import { seatLimit } from '../../api/_lib/teamDeps.js'
import { handleTeamsChange, handleTeamsRead, hashToken } from '../../api/_lib/teams.js'

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const OWNER = id(1), EDITOR = id(2), VIEWER = id(3), STRANGER = id(4), TEAM = id(100)

// An in-memory store that answers the same questions as the real one.
function setup({ plan = 'business', seats = 5 } = {}) {
  const state = {
    teams: [{ id: TEAM, name: 'Acme', ownerId: OWNER }],
    members: [{ teamId: TEAM, userId: OWNER, role: 'owner' }, { teamId: TEAM, userId: EDITOR, role: 'editor' }, { teamId: TEAM, userId: VIEWER, role: 'viewer' }],
    invites: [],
    workspaces: [],
  }
  const store = {
    teamsOf: async (userId) => state.members.filter((m) => m.userId === userId).map((m) => ({ ...state.teams.find((t) => t.id === m.teamId), role: m.role })),
    roleOf: async (teamId, userId) => state.members.find((m) => m.teamId === teamId && m.userId === userId)?.role || null,
    members: async (teamId) => state.members.filter((m) => m.teamId === teamId).map((m) => ({ ...m, email: `${m.userId.slice(-1)}@x.test` })),
    openInvites: async (teamId) => state.invites.filter((i) => i.team_id === teamId && !i.revoked && !i.used_at),
    plan: async () => plan,
    createTeam: async (name, ownerId) => { const team = { id: id(200 + state.teams.length), name, ownerId }; state.teams.push(team); return team },
    addMember: async (teamId, userId, role) => {
      if (state.members.filter((m) => m.teamId === teamId).length >= seats) throw new Error('Database request failed (400) team_limit:seats')
      state.members.push({ teamId, userId, role })
    },
    createWorkspace: async (teamId) => { state.workspaces.push(teamId) },
    removeTeam: async (teamId) => { state.teams = state.teams.filter((t) => t.id !== teamId); state.members = state.members.filter((m) => m.teamId !== teamId) },
    setApprovalRule: async (teamId, required) => { state.teams.find((t) => t.id === teamId).requireApproval = required },
    renameTeam: async (teamId, name) => { state.teams.find((t) => t.id === teamId).name = name },
    setRole: async (teamId, userId, role) => { const m = state.members.find((x) => x.teamId === teamId && x.userId === userId && x.role !== 'owner'); if (m) m.role = role },
    removeMember: async (teamId, userId) => { state.members = state.members.filter((m) => !(m.teamId === teamId && m.userId === userId && m.role !== 'owner')) },
    createInvite: async (row) => { state.invites.push({ id: id(300 + state.invites.length), ...row, revoked: false, used_at: null }) },
    revokeInvite: async (teamId, inviteId) => { const i = state.invites.find((x) => x.id === inviteId && x.team_id === teamId); if (i) i.revoked = true },
    claimInvite: async (hash, userId) => { const i = state.invites.find((x) => x.token_hash === hash && !x.revoked && !x.used_at && new Date(x.expires_at) > new Date()); if (!i) return null; i.used_at = 'now'; i.used_by = userId; return i },
    releaseInvite: async (inviteId) => { const i = state.invites.find((x) => x.id === inviteId); i.used_at = null },
  }
  const deps = { store, seatLimit, authenticate: async (req) => { const t = req.headers.get('authorization')?.slice(7); return t ? { id: t } : null } }
  const get = (as) => handleTeamsRead(new Request('https://x/api/teams', { headers: as ? { authorization: `Bearer ${as}` } : {} }), deps)
  const post = (as, body) => handleTeamsChange(new Request('https://x/api/teams', { method: 'POST', headers: as ? { authorization: `Bearer ${as}` } : {}, body: JSON.stringify(body) }), deps)
  return { state, get, post }
}

describe('approval rule', () => {
  it('only the owner switches it, and everyone in the team sees it', async () => {
    const { get, post } = setup()
    expect((await post(EDITOR, { action: 'setApprovalRule', teamId: TEAM, required: true })).status).toBe(403)
    expect((await post(OWNER, { action: 'setApprovalRule', teamId: TEAM, required: 'yes' })).status).toBe(400)
    expect((await post(STRANGER, { action: 'setApprovalRule', teamId: TEAM, required: true })).status).toBe(404)
    expect((await post(OWNER, { action: 'setApprovalRule', teamId: TEAM, required: true })).status).toBe(200)
    expect((await (await get(EDITOR)).json()).teams[0].requireApproval).toBe(true)
    await post(OWNER, { action: 'setApprovalRule', teamId: TEAM, required: false })
    expect((await (await get(EDITOR)).json()).teams[0].requireApproval).toBe(false)
  })
})

describe('reading teams', () => {
  it('needs sign-in and only shows a person their own teams', async () => {
    const { get } = setup()
    expect((await get()).status).toBe(401)
    expect((await (await get(STRANGER)).json()).teams).toEqual([])
    const body = await (await get(OWNER)).json()
    expect(body.teams[0]).toMatchObject({ name: 'Acme', role: 'owner', plan: 'business', seats: { used: 3, limit: 5 } })
    expect(body.teams[0].members.find((m) => m.userId === OWNER).you).toBe(true)
  })
  it('shows open invites to the owner only', async () => {
    const { get, post } = setup()
    await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })
    expect((await (await get(OWNER)).json()).teams[0].invites).toHaveLength(1)
    expect((await (await get(EDITOR)).json()).teams[0].invites).toEqual([])
  })
})

describe('creating a team', () => {
  it('creates the team, its owner seat and an empty workspace', async () => {
    const { state, post } = setup()
    const response = await post(STRANGER, { action: 'create', name: '  New team ' })
    expect(response.status).toBe(201)
    expect(state.teams.at(-1).name).toBe('New team')
    expect(state.members.some((m) => m.userId === STRANGER && m.role === 'owner')).toBe(true)
    expect(state.workspaces).toHaveLength(1)
  })
  it('rejects bad names and cleans up when the plan has no seats', async () => {
    const { state, post } = setup({ seats: 0 })
    expect((await post(STRANGER, { action: 'create', name: 'x' })).status).toBe(400)
    const response = await post(STRANGER, { action: 'create', name: 'Free team' })
    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('seats_full')
    expect(state.teams.map((t) => t.name)).toEqual(['Acme'])
  })
})

describe('invites', () => {
  it('only the owner can invite, and only to a known role', async () => {
    const { post } = setup()
    expect((await post(EDITOR, { action: 'invite', teamId: TEAM, role: 'viewer' })).status).toBe(403)
    expect((await post(OWNER, { action: 'invite', teamId: TEAM, role: 'owner' })).status).toBe(400)
    expect((await post(STRANGER, { action: 'invite', teamId: TEAM, role: 'viewer' })).status).toBe(404)
  })
  it('stores only a hash and the link works once', async () => {
    const { state, post } = setup()
    const { token } = await (await post(OWNER, { action: 'invite', teamId: TEAM, role: 'approver' })).json()
    expect(state.invites[0].token_hash).toBe(hashToken(token))
    expect(JSON.stringify(state.invites)).not.toContain(token)
    const joined = await post(STRANGER, { action: 'accept', token })
    expect(await joined.json()).toMatchObject({ teamId: TEAM, role: 'approver' })
    expect(state.members.find((m) => m.userId === STRANGER).role).toBe('approver')
    expect((await post(id(9), { action: 'accept', token })).status).toBe(400)
  })
  it('refuses a revoked, expired, made-up or unsigned token', async () => {
    const { state, post } = setup()
    const { token } = await (await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).json()
    await post(OWNER, { action: 'revokeInvite', teamId: TEAM, inviteId: state.invites[0].id })
    expect((await post(STRANGER, { action: 'accept', token })).status).toBe(400)
    const second = await (await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).json()
    state.invites[1].expires_at = new Date(Date.now() - 1000).toISOString()
    expect((await post(STRANGER, { action: 'accept', token: second.token })).status).toBe(400)
    expect((await post(STRANGER, { action: 'accept', token: 'a'.repeat(43) })).status).toBe(400)
    expect((await post(undefined, { action: 'accept', token })).status).toBe(401)
  })
  it('gives the invite back when the team is full', async () => {
    const { state, post } = setup({ seats: 3 })
    const { token } = await (await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).json()
    const response = await post(STRANGER, { action: 'accept', token })
    expect(response.status).toBe(403)
    expect(state.invites[0].used_at).toBeNull()
  })
  it('does not use up an invite for someone already in the team', async () => {
    const { state, post } = setup()
    const { token } = await (await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).json()
    expect(await (await post(EDITOR, { action: 'accept', token })).json()).toMatchObject({ alreadyMember: true })
    expect(state.invites[0].used_at).toBeNull()
    expect(state.members.find((m) => m.userId === EDITOR).role).toBe('editor')
  })
  it('limits open invites', async () => {
    const { post } = setup()
    for (let i = 0; i < 10; i += 1) expect((await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).status).toBe(201)
    expect((await post(OWNER, { action: 'invite', teamId: TEAM, role: 'viewer' })).status).toBe(400)
  })
})

describe('managing members', () => {
  it('owner changes roles and removes members; others cannot', async () => {
    const { state, post } = setup()
    expect((await post(EDITOR, { action: 'setRole', teamId: TEAM, userId: VIEWER, role: 'editor' })).status).toBe(403)
    expect((await post(OWNER, { action: 'setRole', teamId: TEAM, userId: VIEWER, role: 'approver' })).status).toBe(200)
    expect(state.members.find((m) => m.userId === VIEWER).role).toBe('approver')
    expect((await post(OWNER, { action: 'setRole', teamId: TEAM, userId: OWNER, role: 'viewer' })).status).toBe(200)
    expect(state.members.find((m) => m.userId === OWNER).role).toBe('owner')
    expect((await post(OWNER, { action: 'setRole', teamId: TEAM, userId: id(8), role: 'viewer' })).status).toBe(404)
    expect((await post(OWNER, { action: 'removeMember', teamId: TEAM, userId: EDITOR })).status).toBe(200)
    expect(state.members.some((m) => m.userId === EDITOR)).toBe(false)
    expect((await post(OWNER, { action: 'removeMember', teamId: TEAM, userId: OWNER })).status).toBe(400)
  })
  it('members can leave but the owner cannot', async () => {
    const { state, post } = setup()
    expect((await post(VIEWER, { action: 'leave', teamId: TEAM })).status).toBe(200)
    expect(state.members.some((m) => m.userId === VIEWER)).toBe(false)
    expect((await post(OWNER, { action: 'leave', teamId: TEAM })).status).toBe(400)
  })
  it('only the owner renames, with a valid name', async () => {
    const { state, post } = setup()
    expect((await post(EDITOR, { action: 'rename', teamId: TEAM, name: 'Nope' })).status).toBe(403)
    expect((await post(OWNER, { action: 'rename', teamId: TEAM, name: '' })).status).toBe(400)
    expect((await post(OWNER, { action: 'rename', teamId: TEAM, name: 'Studio' })).status).toBe(200)
    expect(state.teams[0].name).toBe('Studio')
  })
  it('rejects unknown actions and bad ids', async () => {
    const { post } = setup()
    expect((await post(OWNER, { action: 'deleteEverything', teamId: TEAM })).status).toBe(400)
    expect((await post(OWNER, { action: 'rename', teamId: 'nope', name: 'Studio' })).status).toBe(400)
  })
})

describe('migration 0010', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0010_team_workspaces.sql', import.meta.url), 'utf8')
  it('gives the browser no write access to membership or invites', () => {
    for (const table of ['teams', 'team_members', 'team_invites', 'team_workspaces']) expect(sql).toContain(`alter table public.${table} enable row level security`)
    expect(sql).not.toMatch(/on public\.(teams|team_members|team_invites) for (insert|update|delete)/)
    expect(sql).not.toMatch(/on public\.team_invites for/)
    expect(sql).not.toMatch(/on public\.team_workspaces for (insert|delete)/)
  })
  it('keeps server-only functions away from signed-in users', () => {
    for (const fn of ['team_member_emails(uuid)', 'team_owner_plan(uuid)', 'enforce_team_approvals()', 'enforce_team_seats()']) expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated`)
  })
})

describe('team seats follow the purchased plan', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0011_plan_team_seats.sql', import.meta.url), 'utf8')
  const fromSql = Object.fromEntries([...sql.matchAll(/when '(\w+)' then (\d+)/g)].map(([, plan, n]) => [plan, Number(n)]))
  it('has the same seat numbers in the database and the app', () => {
    for (const id of PLAN_ORDER) expect(fromSql[id], id).toBe(PLANS[id].limits.seats)
  })
  it('gives the free plan one seat, just the owner, and more as plans go up', () => {
    expect(PLAN_ORDER.map((id) => seatLimit(id))).toEqual([1, 2, 3, 5, 15])
    expect(seatLimit('something-else')).toBe(1)
  })
})

describe('migration 0015: approval rule', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0015_approval_rule.sql', import.meta.url), 'utf8')
  it('is off by default, only adds things, and keeps the function private', () => {
    expect(sql).toMatch(/require_approval boolean not null default false/)
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
    expect(sql).toMatch(/revoke all on function public\.enforce_approval_rule/)
  })
  it('stamps the submitter from the account and blocks self-approval', () => {
    expect(sql).toContain("to_jsonb(uid::text)")
    expect(sql).toContain("raise exception 'self_approval'")
    expect(sql).toContain("raise exception 'approval_required'")
  })
})
