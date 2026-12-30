import { handleOauthCallback } from './_lib/leaderboard.js'
import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handlePublishCallback, isPublishState } from './_lib/publish.js'
import { servePublish } from './_lib/publishDeps.js'

// Where Google sends the member's browser back after they approve (or refuse) access. One address
// serves both connections: read-only access for the Leaderboard, and the optional upload permission
// for publishing. The signed state says which one the member started.
export const GET = (request) => {
  const state = new URL(request.url).searchParams.get('state')
  return isPublishState(state) ? servePublish(request, handlePublishCallback) : serveLeaderboard(request, handleOauthCallback)
}
