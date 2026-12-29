import { handleInstagram } from './_lib/instagram.js'
import { serveInstagram } from './_lib/instagramDeps.js'
import { preflight } from './_lib/runtime.js'

export const POST = (request) => serveInstagram(request, handleInstagram)
export const OPTIONS = preflight
