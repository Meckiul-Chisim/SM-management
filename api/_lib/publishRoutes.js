// One endpoint (/api/publish) serves both publishing connections, so the app stays under the host's
// function limit. `platform` picks which: 'instagram', or YouTube when it is absent.

import { handleInstagramAct, handleInstagramRead } from './instagram.js'
import { handlePublishAct, handlePublishRead } from './publish.js'

export const routePublishRead = (request, deps) =>
  new URL(request.url).searchParams.get('platform') === 'instagram' ? handleInstagramRead(request, deps) : handlePublishRead(request, deps)

export async function routePublishAct(request, deps) {
  // Read the body from a copy so the chosen handler can read it again.
  const body = await request.clone().json().catch(() => null)
  return body?.platform === 'instagram' ? handleInstagramAct(request, deps) : handlePublishAct(request, deps)
}
