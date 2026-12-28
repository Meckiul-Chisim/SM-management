import { serveNetwork } from './_lib/networkDeps.js'
import { handleNetworkRead, handleNetworkAct } from './_lib/network.js'
import { preflight } from './_lib/runtime.js'

// GET  /api/network -> public creator profiles, one profile, the people you follow, or your own settings.
// POST /api/network -> save your profile, follow, unfollow, or report a profile (sign-in needed).
export const GET = (request) => serveNetwork(request, handleNetworkRead)
export const POST = (request) => serveNetwork(request, handleNetworkAct)
export const OPTIONS = preflight
