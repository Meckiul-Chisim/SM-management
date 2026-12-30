import { handleOauthCallback } from './_lib/leaderboard.js'
import { serveLeaderboard } from './_lib/leaderboardDeps.js'
import { handleInstagramCallback, statePurpose } from './_lib/instagram.js'
import { handlePublishCallback } from './_lib/publish.js'
import { servePublish } from './_lib/publishDeps.js'

// Where Google and Instagram send the member's browser back after they approve (or refuse) access.
// One address serves every connection: read-only YouTube access for the Leaderboard, the optional
// YouTube upload permission, and the optional Instagram permission. The signed state says which one
// the member started.
export const GET = (request) => {
  const purpose = statePurpose(new URL(request.url).searchParams.get('state'))
  if (purpose === 'instagram') return servePublish(request, handleInstagramCallback)
  if (purpose === 'publish') return servePublish(request, handlePublishCallback)
  return serveLeaderboard(request, handleOauthCallback)
}
