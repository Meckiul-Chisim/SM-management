// Team workspaces: the server endpoint behind the Team page. Every call needs sign-in.

import { call } from './apiCall.js'

export const fetchTeams = (token) => call('/api/teams', token)

const act = (token, body) => call('/api/teams', token, { method: 'POST', body })

export const createTeam = (token, name) => act(token, { action: 'create', name })
export const createInvite = (token, teamId, role) => act(token, { action: 'invite', teamId, role })
export const revokeInvite = (token, teamId, inviteId) => act(token, { action: 'revokeInvite', teamId, inviteId })
export const acceptInvite = (token, inviteToken) => act(token, { action: 'accept', token: inviteToken })
export const setMemberRole = (token, teamId, userId, role) => act(token, { action: 'setRole', teamId, userId, role })
export const removeMember = (token, teamId, userId) => act(token, { action: 'removeMember', teamId, userId })
export const leaveTeam = (token, teamId) => act(token, { action: 'leave', teamId })
export const renameTeam = (token, teamId, name) => act(token, { action: 'rename', teamId, name })
export const setApprovalRule = (token, teamId, required) => act(token, { action: 'setApprovalRule', teamId, required })
