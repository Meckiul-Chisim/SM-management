import { handlePublishAct, handlePublishRead } from './_lib/publish.js'
import { servePublish } from './_lib/publishDeps.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/publish -> your publishing connection and the uploads left today (sign-in needed).
// POST /api/publish -> connect (start), get a short-lived upload token (token), or disconnect.
export const GET = (request) => servePublish(request, handlePublishRead)
export const POST = (request) => servePublish(request, handlePublishAct)
export const OPTIONS = preflight
