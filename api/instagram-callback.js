import { handleInstagramCallback } from './_lib/instagram.js'
import { serveInstagram } from './_lib/instagramDeps.js'

export const GET = (request) => serveInstagram(request, handleInstagramCallback)
