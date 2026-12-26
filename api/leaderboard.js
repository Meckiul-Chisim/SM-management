import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handleBoardRead, handleBoardAct } from './_lib/leaderboard.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/leaderboard -> the public board (no sign-in); adds "me" when a token is sent.
// POST /api/leaderboard -> links and verifies the member's YouTube channel, or reads its views again.
// Views always come from YouTube, never from the browser.
export const GET = (request) => serveLeaderboard(request, handleBoardRead)
export const POST = (request) => serveLeaderboard(request, handleBoardAct)
export const OPTIONS = preflight
