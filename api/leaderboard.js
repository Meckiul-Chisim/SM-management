import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handleBoardChange, handleBoardRead } from './_lib/leaderboard.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/leaderboard   -> the public board (no sign-in); adds "me" when a token is sent
// POST /api/leaderboard   -> { displayName, hidden }: the signed-in member's own listing
export const GET = (request) => serveLeaderboard(request, handleBoardRead)
export const POST = (request) => serveLeaderboard(request, handleBoardChange)
export const OPTIONS = preflight
