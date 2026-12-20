import { serveCreators } from './_lib/creatorDeps.js'
import { preflight } from './_lib/runtime.js'
import { handleCreatorsChange, handleCreatorsRead } from './_lib/creators.js'

// GET  /api/creators                          -> the person's tracked creators and their numbers
// POST /api/creators { action, ... }          -> action is "add", "refresh", "record" or "remove"
export const GET = (request) => serveCreators(request, handleCreatorsRead)
export const POST = (request) => serveCreators(request, handleCreatorsChange)
export const OPTIONS = preflight
