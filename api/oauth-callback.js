import { handleOauthCallback } from './_lib/leaderboard.js'
import { serveLeaderboard } from './_lib/leaderboardDeps.js'

// Where Google sends the member's browser back after they approve (or refuse) read-only
// YouTube access. It then returns them to the Leaderboard page.
export const GET = (request) => serveLeaderboard(request, handleOauthCallback)
