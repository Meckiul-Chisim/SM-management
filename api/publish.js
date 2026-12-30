import { routePublishAct, routePublishRead } from './_lib/publishRoutes.js'
import { servePublish } from './_lib/publishDeps.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/publish[?platform=instagram] -> your publishing connection and the posts left today (sign-in needed).
// POST /api/publish -> connect, get an upload token or post, disconnect. See publishRoutes.js.
export const GET = (request) => servePublish(request, routePublishRead)
export const POST = (request) => servePublish(request, routePublishAct)
export const OPTIONS = preflight
