// Calls to this app's own billing endpoints (the files in /api). Every call sends the
// signed-in person's token; the server checks it and decides what that person may do.

export class BillingError extends Error {
  constructor(message, code, status) {
    super(message)
    this.code = code
    this.status = status
  }
}

async function call(path, token, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new BillingError('Could not reach the server. Check your connection and try again.', 'network', 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new BillingError(data?.error?.message || 'Something went wrong. Please try again.', data?.error?.code || 'error', response.status)
  }
  return data
}

export const fetchSubscription = (token) => call('/api/subscription', token)
export const startCheckout = (token, plan, interval) => call('/api/checkout', token, { method: 'POST', body: { plan, interval } })
export const requestPlanChange = (token, plan, interval) => call('/api/change-plan', token, { method: 'POST', body: { plan, interval } })
export const openPortal = (token) => call('/api/portal', token, { method: 'POST', body: {} })
export const changeCancellation = (token, action) => call('/api/subscription', token, { method: 'POST', body: { action } })
