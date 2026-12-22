import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handleBoardRead } from './_lib/leaderboard.js'
import { preflight } from './_lib/runtime.js'

// GET /api/leaderboard -> the public board (no sign-in); adds "me" when a token is sent.
// Nothing is written here: the board is built from members' own workspaces by a database trigger.
export const GET = (request) => serveLeaderboard(request, handleBoardRead)
export const OPTIONS = preflight
