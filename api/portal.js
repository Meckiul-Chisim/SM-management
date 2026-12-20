import { handlePortal } from './_lib/handlers.js'
import { fail, preflight, serve } from './_lib/runtime.js'

// POST /api/portal  ->  { url }  (Dodo customer portal)
export const POST = (request) => serve(request, handlePortal)
export const GET = () => fail(405, 'method_not_allowed', 'Use POST.')
export const OPTIONS = preflight
