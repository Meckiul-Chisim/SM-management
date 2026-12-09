import { handleWebhook } from './_lib/webhookHandler.js'
import { fail, serve } from './_lib/runtime.js'

// POST /api/webhook  (called by Dodo Payments, never by the browser)
export const POST = (request) => serve(request, handleWebhook)
export const GET = () => fail(405, 'method_not_allowed', 'Use POST.')
