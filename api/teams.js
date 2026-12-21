import { serveTeams } from './_lib/teamDeps.js'
import { handleTeamsChange, handleTeamsRead } from './_lib/teams.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/teams   -> the signed-in person's teams, members, seats and open invites
// POST /api/teams   -> { action: create | invite | revokeInvite | accept | setRole | removeMember | leave | rename, ... }
export const GET = (request) => serveTeams(request, handleTeamsRead)
export const POST = (request) => serveTeams(request, handleTeamsChange)
export const OPTIONS = preflight
