import { handleConnectionsAction, handleConnectionsRead } from './_lib/connectionsHandlers.js'
import { serveConnections } from './_lib/connectionsRuntime.js'

// GET  /api/connections  -> platforms and their state
// POST /api/connections  -> { action: 'start' | 'token' | 'disconnect', provider }
export const GET = (request) => serveConnections(request, handleConnectionsRead)
export const POST = (request) => serveConnections(request, handleConnectionsAction)
