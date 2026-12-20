import { handleCheckout } from './_lib/handlers.js'
import { fail, preflight, serve } from './_lib/runtime.js'

// POST /api/checkout  { plan, interval }  ->  { url }  (the Dodo checkout page)
export const POST = (request) => serve(request, handleCheckout)
export const GET = () => fail(405, 'method_not_allowed', 'Use POST.')
export const OPTIONS = preflight
