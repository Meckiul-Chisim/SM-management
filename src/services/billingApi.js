// Calls to the billing endpoints (the files in /api). See apiCall.js for how a call works.

import { ApiError, call } from './apiCall.js'

export { ApiError as BillingError }

export const fetchSubscription = (token) => call('/api/subscription', token)
export const startCheckout = (token, plan, interval) => call('/api/checkout', token, { method: 'POST', body: { plan, interval } })
export const requestPlanChange = (token, plan, interval) => call('/api/change-plan', token, { method: 'POST', body: { plan, interval } })
export const openPortal = (token) => call('/api/portal', token, { method: 'POST', body: {} })
export const changeCancellation = (token, action) => call('/api/subscription', token, { method: 'POST', body: { action } })
