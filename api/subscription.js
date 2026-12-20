import { handleSubscriptionChange, handleSubscriptionRead } from './_lib/handlers.js'
import { preflight, serve } from './_lib/runtime.js'

// GET  /api/subscription                    -> entitlement, subscription, payments
// POST /api/subscription  { action }        -> action is "cancel" or "resume"
export const GET = (request) => serve(request, handleSubscriptionRead)
export const POST = (request) => serve(request, handleSubscriptionChange)
export const OPTIONS = preflight
