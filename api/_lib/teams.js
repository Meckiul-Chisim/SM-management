// Team workspace endpoints, written as plain functions: (request, deps) -> Response.
//
// Membership, invites and roles are changed ONLY here, with the server's service key; the
// browser cannot write those tables. The database enforces seat limits, plan quotas and the
// approval rule (migration 0010), so these checks are about clear messages and ownership.
//
// Invites are links the owner shares themselves. No email is sent. Only a hash of each
// invite token is stored.

import { createHash, randomBytes } from 'node:crypto'
import { fail, json, readJson } from './runtime.js'

export const ROLES = ['owner', 'editor', 'approver', 'viewer']
export const INVITE_ROLES = ['editor', 'approver', 'viewer']
export const INVITE_DAYS = 7
export const MAX_OPEN_INVITES = 10
const NAME_MIN = 2
const NAME_MAX = 60
const EMPTY_WORKSPACE = { brands: [], posts: [], interactions: [] }

const eq = (value) => `eq.${encodeURIComponent(value)}`
export const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex')
const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

export function createTeamStore(rest) {
  return {
    async teamsOf(userId) {
      const rows = (await rest.select('team_members', `user_id=${eq(userId)}&select=role,teams(id,name,owner_id,require_approval)`)) || []
      return rows.filter((row) => row.teams).map((row) => ({ id: row.teams.id, name: row.teams.name, ownerId: row.teams.owner_id, requireApproval: Boolean(row.teams.require_approval), role: row.role }))
    },
    async roleOf(teamId, userId) {
      const rows = await rest.select('team_members', `team_id=${eq(teamId)}&user_id=${eq(userId)}&select=role&limit=1`)
      return rows?.[0]?.role || null
    },
    async members(teamId) {
      const [rows, emails] = await Promise.all([
        rest.select('team_members', `team_id=${eq(teamId)}&select=user_id,role&order=created_at.asc`),
        rest.rpc('team_member_emails', { p_team: teamId }),
      ])
      const byId = new Map((emails || []).map((row) => [row.user_id, row.email]))
      return (rows || []).map((row) => ({ userId: row.user_id, role: row.role, email: byId.get(row.user_id) || '' }))
    },
    async openInvites(teamId) {
      return (await rest.select('team_invites', `team_id=${eq(teamId)}&revoked=eq.false&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id,role,expires_at&order=created_at.desc`)) || []
    },
    async plan(teamId) {
      const plan = await rest.rpc('team_owner_plan', { p_team: teamId })
      return typeof plan === 'string' ? plan : 'free'
    },
    async createTeam(name, ownerId) {
      const rows = await rest.insert('teams', { name, owner_id: ownerId })
      return rows[0]
    },
    async addMember(teamId, userId, role) {
      await rest.insert('team_members', { team_id: teamId, user_id: userId, role })
    },
    async createWorkspace(teamId) {
      await rest.insert('team_workspaces', { team_id: teamId, data: EMPTY_WORKSPACE })
    },
    async removeTeam(teamId) {
      await rest.remove('teams', `id=${eq(teamId)}`)
    },
    async renameTeam(teamId, name) {
      await rest.patch('teams', `id=${eq(teamId)}`, { name })
    },
    async setApprovalRule(teamId, required) {
      await rest.patch('teams', `id=${eq(teamId)}`, { require_approval: required })
    },
    async setRole(teamId, userId, role) {
      await rest.patch('team_members', `team_id=${eq(teamId)}&user_id=${eq(userId)}&role=neq.owner`, { role })
    },
    async removeMember(teamId, userId) {
      await rest.remove('team_members', `team_id=${eq(teamId)}&user_id=${eq(userId)}&role=neq.owner`)
    },
    async createInvite(row) {
      await rest.insert('team_invites', row)
    },
    async revokeInvite(teamId, inviteId) {
      await rest.patch('team_invites', `id=${eq(inviteId)}&team_id=${eq(teamId)}`, { revoked: true })
    },
    // Marks an invite used, only if it is still open. Returns the invite, or null.
    async claimInvite(tokenHash, userId) {
      const rows = await rest.patch('team_invites', `token_hash=${eq(tokenHash)}&revoked=eq.false&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`, { used_by: userId, used_at: new Date().toISOString() })
      return rows?.[0] || null
    },
    async releaseInvite(inviteId) {
      await rest.patch('team_invites', `id=${eq(inviteId)}`, { used_by: null, used_at: null })
    },
  }
}

// Turns a database refusal into a message the person can act on. Returns a Response or null.
function limitReply(error) {
  const text = String(error?.message || error)
  if (text.includes('team_limit:seats')) return fail(403, 'seats_full', 'This team has no free seats. A higher plan includes more team members.')
  if (text.includes('team_limit:teams')) return fail(403, 'team_limit', 'You can own up to 3 teams.')
  return null
}

export function nameProblem(raw) {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (name.length < NAME_MIN || name.length > NAME_MAX) return `Use between ${NAME_MIN} and ${NAME_MAX} characters for the team name.`
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'Remove special characters from the team name.'
  return ''
}

async function describeTeam(deps, team, userId) {
  const [members, plan] = await Promise.all([deps.store.members(team.id), deps.store.plan(team.id)])
  const isOwner = team.role === 'owner'
  return {
    id: team.id,
    name: team.name,
    role: team.role,
    requireApproval: Boolean(team.requireApproval),
    plan,
    seats: { used: members.length, limit: deps.seatLimit(plan) },
    members: members.map((member) => ({ userId: member.userId, email: member.email, role: member.role, you: member.userId === userId })),
    // Only the owner manages invites.
    invites: isOwner ? (await deps.store.openInvites(team.id)).map((invite) => ({ id: invite.id, role: invite.role, expiresAt: invite.expires_at })) : [],
  }
}

// GET: the signed-in person's teams, with members, seats and (for owners) open invites.
export async function handleTeamsRead(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const teams = await deps.store.teamsOf(user.id)
  return json(200, { teams: await Promise.all(teams.map((team) => describeTeam(deps, team, user.id))) })
}

const actions = {
  async create(body, user, deps) {
    const problem = nameProblem(body.name)
    if (problem) return fail(400, 'bad_name', problem)
    let team
    try {
      team = await deps.store.createTeam(body.name.trim(), user.id)
      await deps.store.addMember(team.id, user.id, 'owner')
      await deps.store.createWorkspace(team.id)
    } catch (error) {
      // Undo a half-made team so nothing is left behind.
      if (team?.id) await deps.store.removeTeam(team.id).catch(() => {})
      return limitReply(error) || Promise.reject(error)
    }
    return json(201, { teamId: team.id })
  },

  async invite(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can invite people.')
    if (!INVITE_ROLES.includes(body.role)) return fail(400, 'bad_role', 'Choose editor, approver or viewer.')
    if ((await deps.store.openInvites(body.teamId)).length >= MAX_OPEN_INVITES) return fail(400, 'too_many_invites', 'Revoke an unused invite before creating another.')
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString()
    await deps.store.createInvite({ team_id: body.teamId, token_hash: hashToken(token), role: body.role, created_by: user.id, expires_at: expiresAt })
    // The token is shown once. Only its hash is kept.
    return json(201, { token, expiresAt })
  },

  async revokeInvite(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can revoke invites.')
    if (!isUuid(body.inviteId)) return fail(400, 'bad_request', 'Choose an invite.')
    await deps.store.revokeInvite(body.teamId, body.inviteId)
    return json(200, { done: true })
  },

  async setRole(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can change roles.')
    if (!INVITE_ROLES.includes(body.role)) return fail(400, 'bad_role', 'Choose editor, approver or viewer.')
    if (!isUuid(body.userId)) return fail(400, 'bad_request', 'Choose a member.')
    if ((await deps.store.roleOf(body.teamId, body.userId)) === null) return fail(404, 'not_a_member', 'That person is not in this team.')
    await deps.store.setRole(body.teamId, body.userId, body.role)
    return json(200, { done: true })
  },

  async removeMember(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can remove members.')
    if (!isUuid(body.userId)) return fail(400, 'bad_request', 'Choose a member.')
    if (body.userId === user.id) return fail(400, 'owner_cannot_leave', 'The owner cannot be removed from their own team.')
    await deps.store.removeMember(body.teamId, body.userId)
    return json(200, { done: true })
  },

  async leave(body, user, deps, role) {
    if (role === 'owner') return fail(400, 'owner_cannot_leave', 'The owner cannot leave the team.')
    await deps.store.removeMember(body.teamId, user.id)
    return json(200, { done: true })
  },

  async setApprovalRule(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can change this rule.')
    if (typeof body.required !== 'boolean') return fail(400, 'bad_request', 'Say whether approval is required.')
    await deps.store.setApprovalRule(body.teamId, body.required)
    return json(200, { done: true })
  },

  async rename(body, user, deps, role) {
    if (role !== 'owner') return fail(403, 'owner_only', 'Only the team owner can rename the team.')
    const problem = nameProblem(body.name)
    if (problem) return fail(400, 'bad_name', problem)
    await deps.store.renameTeam(body.teamId, body.name.trim())
    return json(200, { done: true })
  },
}

// Joining needs no existing role: the invite token is the permission.
async function accept(body, user, deps) {
  if (typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 200) return fail(400, 'bad_invite', 'This invite link is not valid.')
  const invite = await deps.store.claimInvite(hashToken(body.token), user.id)
  if (!invite) return fail(400, 'bad_invite', 'This invite link is invalid, expired or already used. Ask the team owner for a new one.')
  if ((await deps.store.roleOf(invite.team_id, user.id)) !== null) {
    await deps.store.releaseInvite(invite.id)
    return json(200, { teamId: invite.team_id, alreadyMember: true })
  }
  try {
    await deps.store.addMember(invite.team_id, user.id, invite.role)
  } catch (error) {
    // Give the invite back so the owner does not have to make a new one.
    await deps.store.releaseInvite(invite.id).catch(() => {})
    return limitReply(error) || Promise.reject(error)
  }
  return json(200, { teamId: invite.team_id, role: invite.role })
}

// POST { action, ... }
export async function handleTeamsChange(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  const body = await readJson(request)
  if (!body || typeof body.action !== 'string') return fail(400, 'bad_request', 'Send a JSON body with an action.')

  if (body.action === 'create') return actions.create(body, user, deps)
  if (body.action === 'accept') return accept(body, user, deps)

  const handler = actions[body.action]
  if (!handler || ['create'].includes(body.action)) return fail(400, 'bad_request', 'Unknown action.')
  if (!isUuid(body.teamId)) return fail(400, 'bad_request', 'Choose a team.')
  const role = await deps.store.roleOf(body.teamId, user.id)
  // Not a member: the same answer as a team that does not exist.
  if (!role) return fail(404, 'no_such_team', 'That team was not found.')
  return handler(body, user, deps, role)
}
