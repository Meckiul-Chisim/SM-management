import { handleOauthCallback } from './_lib/connectionsHandlers.js'
import { serveConnections } from './_lib/connectionsRuntime.js'

// Where a platform sends the person back after they approve (or refuse) access.
export const GET = (request) => serveConnections(request, handleOauthCallback)
