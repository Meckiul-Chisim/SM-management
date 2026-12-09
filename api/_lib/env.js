// Server settings, read from environment variables and checked before they are used.
// Nothing here is ever sent to the browser. Secrets never go in a VITE_ variable.

import { isPaidPlan, PLAN_ORDER, BILLING_INTERVALS } from '../../src/config/plans.js'

export const DODO_ENVIRONMENTS = ['test_mode', 'live_mode']

// Product ID variable name for each paid plan and interval, e.g. DODO_PRODUCT_ID_PRO_MONTHLY.
export const productEnvName = (planId, interval) => `DODO_PRODUCT_ID_${planId.toUpperCase()}_${interval.toUpperCase()}`

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function readEnv(source = process.env) {
  const problems = []
  const missing = []

  const need = (name) => {
    const value = clean(source[name])
    if (!value) missing.push(name)
    return value
  }

  const dodoEnvironment = clean(source.DODO_PAYMENTS_ENVIRONMENT) || 'test_mode'
  if (!DODO_ENVIRONMENTS.includes(dodoEnvironment)) {
    problems.push(`DODO_PAYMENTS_ENVIRONMENT must be "test_mode" or "live_mode" (found "${dodoEnvironment}").`)
  }

  const apiKey = need('DODO_PAYMENTS_API_KEY')
  // Test keys start with dodo_test_ and live keys with dodo_live_. A key from the other mode
  // would be rejected by Dodo, so say so clearly instead of failing at checkout.
  if (apiKey && DODO_ENVIRONMENTS.includes(dodoEnvironment)) {
    const expected = dodoEnvironment === 'live_mode' ? 'dodo_live_' : 'dodo_test_'
    const other = dodoEnvironment === 'live_mode' ? 'dodo_test_' : 'dodo_live_'
    if (apiKey.startsWith(other)) problems.push(`DODO_PAYMENTS_API_KEY looks like a ${other.slice(5, -1)} key but DODO_PAYMENTS_ENVIRONMENT is ${dodoEnvironment}.`)
    else if (!apiKey.startsWith(expected)) problems.push(`DODO_PAYMENTS_API_KEY should start with ${expected}.`)
  }

  const webhookKey = need('DODO_PAYMENTS_WEBHOOK_KEY')
  const appUrl = clean(source.APP_URL).replace(/\/+$/, '')
  if (!appUrl) missing.push('APP_URL')
  else if (!/^https?:\/\//i.test(appUrl)) problems.push('APP_URL must start with http:// or https://')

  const supabaseUrl = need('SUPABASE_URL').replace(/\/+$/, '')
  const supabaseServiceKey = need('SUPABASE_SERVICE_ROLE_KEY')

  // Product IDs are optional per plan: a plan without one simply cannot be bought yet.
  const products = {}
  for (const planId of PLAN_ORDER.filter(isPaidPlan)) {
    for (const interval of BILLING_INTERVALS) {
      const id = clean(source[productEnvName(planId, interval)])
      if (id) products[`${planId}:${interval}`] = id
    }
  }

  return {
    ok: missing.length === 0 && problems.length === 0,
    missing,
    problems,
    config: { dodoEnvironment, apiKey, webhookKey, appUrl, supabaseUrl, supabaseServiceKey, products },
  }
}

// What a person is told when something is not set up. Names the variables, never their values.
export function describeEnvProblems(result) {
  const parts = []
  if (result.missing.length) parts.push(`Missing: ${result.missing.join(', ')}.`)
  parts.push(...result.problems)
  return parts.join(' ')
}

// Product ID for a plan and interval, or '' when it has not been set.
export const productIdFor = (config, planId, interval) => config.products[`${planId}:${interval}`] || ''

// The plan and interval a Dodo product ID belongs to, or null for an ID we do not recognise.
export function planForProduct(config, productId) {
  for (const [key, id] of Object.entries(config.products)) {
    if (id === productId) {
      const [planId, interval] = key.split(':')
      return { planId, interval }
    }
  }
  return null
}
