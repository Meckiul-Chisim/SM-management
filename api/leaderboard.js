import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handleBoardRead, handleBoardRefresh } from './_lib/leaderboard.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/leaderboard -> the public board (no sign-in); adds "me" when a token is sent.
// POST /api/leaderboard -> reads the signed-in member's linked YouTube videos and updates their place.
// Views always come from YouTube, never from the browser.
export const GET = (request) => serveLeaderboard(request, handleBoardRead)
export const POST = (request) => serveLeaderboard(request, handleBoardRefresh)
export const OPTIONS = preflight
