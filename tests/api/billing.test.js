// @vitest-environment node
import { createHmac } from 'node:crypto'
import DodoPayments from 'dodopayments'
import { describe, expect, it, vi } from 'vitest'
import { pickEntitlement, resolveEntitlement } from '../../src/config/plans.js'
import { handleChangePlan, handleCheckout, handlePortal, handleSubscriptionChange, handleSubscriptionRead } from '../../api/_lib/handlers.js'
import { describeEnvProblems, planForProduct, productIdFor, readEnv } from '../../api/_lib/env.js'
import { serve } from '../../api/_lib/runtime.js'
import { handleWebhook } from '../../api/_lib/webhookHandler.js'

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const SECRET_BYTES = Buffer.from('test-signing-secret-for-webhooks!')
const WEBHOOK_KEY = `whsec_${SECRET_BYTES.toString('base64')}`

const ENV = {
  DODO_PAYMENTS_API_KEY: 'dodo_test_abc',
  DODO_PAYMENTS_WEBHOOK_KEY: WEBHOOK_KEY,
  DODO_PAYMENTS_ENVIRONMENT: 'test_mode',
  APP_URL: 'https://app.example.com/',
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  DODO_PRODUCT_ID_PRO_MONTHLY: 'pdt_pro_m',
  DODO_PRODUCT_ID_BUSINESS_MONTHLY: 'pdt_biz_m',
}
const { config } = readEnv(ENV)

// An in-memory copy of the database, answering the same questions as the real store.
function memoryStore({ emails = {}, overrides = {} } = {}) {
  const state = { subscriptions: [], payments: [], customers: {}, events: {}, writes: 0 }
  return {
    state,
    getPlanOverride: async (id) => overrides[id] || null,
    getSubscriptions: async (id) => state.subscriptions.filter((r) => r.user_id === id),
    getSubscriptionByDodoId: async (id) => state.subscriptions.find((r) => r.dodo_subscription_id === id) || null,
    getPayments: async (id) => state.payments.filter((r) => r.user_id === id),
    getCustomerId: async (id) => state.customers[id] || null,
    findUserByCustomer: async (cid) => Object.keys(state.customers).find((u) => state.customers[u] === cid) || null,
    findUserByConfirmedEmail: async (email) => emails[email] || null,
    saveCustomer: async (u, c) => { state.customers[u] = c },
    upsertSubscription: async (row) => {
      state.writes += 1
      const i = state.subscriptions.findIndex((r) => r.dodo_subscription_id === row.dodo_subscription_id)
      if (i >= 0) state.subscriptions[i] = { ...state.subscriptions[i], ...row }
      else state.subscriptions.push(row)
    },
    upsertPayment: async (row) => {
      state.writes += 1
      const i = state.payments.findIndex((r) => r.dodo_payment_id === row.dodo_payment_id)
      if (i >= 0) state.payments[i] = { ...state.payments[i], ...row }
      else state.payments.push(row)
    },
    updatePaymentStatus: async (id, status) => {
      const row = state.payments.find((r) => r.dodo_payment_id === id)
      if (row) row.status = status
    },
    beginEvent: async (id, type) => {
      if (state.events[id]?.status === 'processed' || state.events[id]?.status === 'ignored') return { duplicate: true }
      state.events[id] = { type, status: 'received' }
      return { duplicate: false }
    },
    finishEvent: async (id, result) => { state.events[id] = { ...state.events[id], ...result } },
  }
}

// The real Dodo SDK does the signature check, so these tests prove the real verification path.
const realDodo = new DodoPayments({ bearerToken: 'dodo_test_abc', webhookKey: WEBHOOK_KEY, environment: 'test_mode' })

function makeDeps(overrides = {}) {
  const store = overrides.store || memoryStore()
  const dodo = {
    webhooks: realDodo.webhooks,
    checkoutSessions: { create: vi.fn(async () => ({ session_id: 'cks_1', checkout_url: 'https://test.checkout.dodopayments.com/session/cks_1' })) },
    subscriptions: { changePlan: vi.fn(async () => ({})), update: vi.fn(async () => ({})) },
    customers: { customerPortal: { create: vi.fn(async () => ({ link: 'https://portal.example/abc' })) } },
    ...overrides.dodo,
  }
  const user = overrides.user === undefined ? { id: USER, email: 'me@example.com', emailConfirmed: true } : overrides.user
  return { config, store, dodo, authenticate: async () => user }
}

function signedRequest(event, { id = 'msg_1', timestamp = Math.floor(Date.now() / 1000), secret = SECRET_BYTES, body } = {}) {
  const raw = body ?? JSON.stringify(event)
  const signature = createHmac('sha256', secret).update(`${id}.${timestamp}.${raw}`).digest('base64')
  return new Request('https://app.example.com/api/webhook', {
    method: 'POST',
    headers: { 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': `v1,${signature}` },
    body: raw,
  })
}

const subscriptionEvent = (type, data = {}, timestamp = '2026-12-08T10:00:00Z') => ({
  business_id: 'bus_1',
  type,
  timestamp,
  data: {
    payload_type: 'Subscription',
    subscription_id: 'sub_1',
    product_id: 'pdt_pro_m',
    status: 'active',
    cancel_at_next_billing_date: false,
    next_billing_date: '2027-01-08T10:00:00Z',
    customer: { customer_id: 'cus_1', email: 'me@example.com' },
    metadata: { user_id: USER },
    ...data,
  },
})

const paymentEvent = (type, data = {}) => ({
  business_id: 'bus_1',
  type,
  timestamp: '2026-12-08T10:00:00Z',
  data: {
    payload_type: 'Payment',
    payment_id: 'pay_1',
    total_amount: 1900,
    currency: 'USD',
    subscription_ids: ['sub_1'],
    customer: { customer_id: 'cus_1', email: 'me@example.com' },
    metadata: { user_id: USER },
    created_at: '2026-12-08T10:00:00Z',
    invoice_url: 'https://invoice.example/1',
    ...data,
  },
})

const jsonRequest = (body) => new Request('https://app.example.com/api/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const bodyOf = (response) => response.json()

describe('environment', () => {
  it('lists what is missing without leaking values', () => {
    const result = readEnv({})
    expect(result.ok).toBe(false)
    expect(result.missing).toEqual(expect.arrayContaining(['DODO_PAYMENTS_API_KEY', 'DODO_PAYMENTS_WEBHOOK_KEY', 'APP_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']))
  })

  it('rejects a live key in test mode and a bad mode name', () => {
    expect(readEnv({ ...ENV, DODO_PAYMENTS_API_KEY: 'dodo_live_x' }).problems.join(' ')).toMatch(/live key/)
    expect(describeEnvProblems(readEnv({ ...ENV, DODO_PAYMENTS_ENVIRONMENT: 'prod' }))).toMatch(/test_mode/)
  })

  it('maps product IDs both ways and leaves unset plans unavailable', () => {
    expect(readEnv(ENV).ok).toBe(true)
    expect(productIdFor(config, 'pro', 'monthly')).toBe('pdt_pro_m')
    expect(productIdFor(config, 'pro', 'annual')).toBe('')
    expect(planForProduct(config, 'pdt_biz_m')).toEqual({ planId: 'business', interval: 'monthly' })
    expect(planForProduct(config, 'pdt_other')).toBeNull()
  })

  it('answers 503 instead of crashing when setup is incomplete', async () => {
    const response = await serve(new Request('https://x/api/checkout'), async () => json200(), { error: 'Missing: X.' })
    expect(response.status).toBe(503)
  })
})

const json200 = () => new Response('{}')

describe('entitlements', () => {
  const sub = (overrides) => ({ plan_id: 'pro', status: 'active', cancel_at_period_end: false, current_period_end: '2027-01-01T00:00:00Z', ...overrides })
  const now = new Date('2026-12-08T00:00:00Z')

  it('gives the paid plan only while the subscription is active', () => {
    expect(resolveEntitlement(sub(), now).planId).toBe('pro')
    for (const status of ['pending', 'cancelled', 'expired', 'failed', 'on_hold', 'paused']) {
      expect(resolveEntitlement(sub({ status }), now).planId).toBe('free')
    }
  })

  it('keeps access during the grace period of a failed renewal, then ends it', () => {
    expect(resolveEntitlement(sub({ status: 'past_due', past_due_ends_at: '2026-12-10T00:00:00Z' }), now).planId).toBe('pro')
    const ended = resolveEntitlement(sub({ status: 'past_due', past_due_ends_at: '2026-12-01T00:00:00Z' }), now)
    expect(ended.planId).toBe('free')
    expect(ended.restricted).toBe(true)
  })

  it('reports a scheduled cancellation while access continues', () => {
    expect(resolveEntitlement(sub({ cancel_at_period_end: true }), now)).toMatchObject({ planId: 'pro', cancelsAt: '2027-01-01T00:00:00Z' })
  })

  it('never grants an unknown plan and picks the best of several rows', () => {
    expect(resolveEntitlement(sub({ plan_id: 'unknown' }), now).planId).toBe('free')
    expect(pickEntitlement([sub({ status: 'cancelled' }), sub({ plan_id: 'business' })], now).planId).toBe('business')
    expect(pickEntitlement([], now).planId).toBe('free')
  })
  it('uses an active server-side Agency override without creating a paid subscription', async () => {
    const store = memoryStore({ overrides: { [USER]: { plan_id: 'agency', active: true, expires_at: null } } })
    const deps = makeDeps({ store })
    const read = await bodyOf(await handleSubscriptionRead(new Request('https://x/api/subscription'), deps))
    expect(read.entitlement).toMatchObject({ planId: 'agency', status: 'admin_granted', isManual: true })
    expect(read.subscription).toBeNull()
    expect(read.payments).toEqual([])
    expect((await handleCheckout(jsonRequest({ plan: 'pro', interval: 'monthly' }), deps)).status).toBe(409)
    expect(store.state.subscriptions).toHaveLength(0)
    expect(store.state.writes).toBe(0)
  })

})

describe('webhook verification', () => {
  it('rejects a bad signature and writes nothing', async () => {
    const deps = makeDeps()
    const response = await handleWebhook(signedRequest(subscriptionEvent('subscription.active'), { secret: Buffer.from('wrong-secret') }), deps)
    expect(response.status).toBe(401)
    expect(deps.store.state.writes).toBe(0)
    expect(deps.store.state.events).toEqual({})
  })

  it('rejects a body that was changed after signing', async () => {
    const deps = makeDeps()
    const signed = signedRequest(subscriptionEvent('subscription.active'))
    const tampered = new Request(signed.url, { method: 'POST', headers: signed.headers, body: JSON.stringify(subscriptionEvent('subscription.active', { product_id: 'pdt_biz_m' })) })
    expect((await handleWebhook(tampered, deps)).status).toBe(401)
    expect(deps.store.state.subscriptions).toHaveLength(0)
  })

  it('rejects an old timestamp (replay) and missing headers', async () => {
    const deps = makeDeps()
    const old = Math.floor(Date.now() / 1000) - 3600
    expect((await handleWebhook(signedRequest(subscriptionEvent('subscription.active'), { timestamp: old }), deps)).status).toBe(401)
    expect((await handleWebhook(new Request('https://x/api/webhook', { method: 'POST', body: '{}' }), deps)).status).toBe(400)
  })
})

describe('webhook processing', () => {
  it('activates the plan only after a verified subscription.active', async () => {
    const deps = makeDeps()
    const response = await handleWebhook(signedRequest(subscriptionEvent('subscription.active')), deps)
    expect(response.status).toBe(200)
    const [row] = deps.store.state.subscriptions
    expect(row).toMatchObject({ user_id: USER, plan_id: 'pro', billing_interval: 'monthly', status: 'active' })
    expect(pickEntitlement(deps.store.state.subscriptions).planId).toBe('pro')
    expect(deps.store.state.customers[USER]).toBe('cus_1')
  })

  it('does not apply the same delivery twice', async () => {
    const deps = makeDeps()
    const event = subscriptionEvent('subscription.active')
    await handleWebhook(signedRequest(event, { id: 'msg_dup' }), deps)
    const again = await handleWebhook(signedRequest(event, { id: 'msg_dup' }), deps)
    expect((await bodyOf(again)).duplicate).toBe(true)
    expect(deps.store.state.writes).toBe(1)
  })

  it('ignores an older event that arrives after a newer one', async () => {
    const deps = makeDeps()
    await handleWebhook(signedRequest(subscriptionEvent('subscription.cancelled', { status: 'cancelled' }, '2026-12-09T10:00:00Z'), { id: 'm2' }), deps)
    await handleWebhook(signedRequest(subscriptionEvent('subscription.active', {}, '2026-12-08T10:00:00Z'), { id: 'm1' }), deps)
    expect(deps.store.state.subscriptions[0].status).toBe('cancelled')
  })

  it('moves a failed renewal to past_due and then back to free access on cancellation', async () => {
    const deps = makeDeps()
    await handleWebhook(signedRequest(subscriptionEvent('subscription.active'), { id: 'a' }), deps)
    await handleWebhook(signedRequest(subscriptionEvent('subscription.past_due', { status: 'past_due', past_due_ends_at: '2099-01-01T00:00:00Z' }, '2026-12-09T00:00:00Z'), { id: 'b' }), deps)
    expect(pickEntitlement(deps.store.state.subscriptions).planId).toBe('pro')
    await handleWebhook(signedRequest(subscriptionEvent('subscription.cancelled', { status: 'cancelled' }, '2026-12-10T00:00:00Z'), { id: 'c' }), deps)
    expect(pickEntitlement(deps.store.state.subscriptions).planId).toBe('free')
  })

  it('grants nothing for a product it does not recognise', async () => {
    const deps = makeDeps()
    await handleWebhook(signedRequest(subscriptionEvent('subscription.active', { product_id: 'pdt_mystery' })), deps)
    expect(deps.store.state.subscriptions[0].plan_id).toBe('unknown')
    expect(pickEntitlement(deps.store.state.subscriptions).planId).toBe('free')
  })

  it('finds the person by a confirmed email when no user id came with the event', async () => {
    const deps = makeDeps({ store: memoryStore({ emails: { 'me@example.com': USER } }) })
    await handleWebhook(signedRequest(subscriptionEvent('subscription.active', { metadata: {} })), deps)
    expect(deps.store.state.subscriptions[0].user_id).toBe(USER)
  })

  it('records an unmatched event instead of guessing', async () => {
    const deps = makeDeps()
    const response = await handleWebhook(signedRequest(subscriptionEvent('subscription.active', { metadata: {}, customer: { customer_id: 'cus_x', email: 'stranger@example.com' } })), deps)
    expect((await bodyOf(response)).result).toBe('unmatched')
    expect(deps.store.state.subscriptions).toHaveLength(0)
  })

  it('records payments and later refunds, and answers 500 so Dodo retries a real failure', async () => {
    const deps = makeDeps()
    await handleWebhook(signedRequest(paymentEvent('payment.succeeded'), { id: 'p1' }), deps)
    expect(deps.store.state.payments[0]).toMatchObject({ dodo_payment_id: 'pay_1', status: 'succeeded', amount: 1900, user_id: USER })
    await handleWebhook(signedRequest({ type: 'refund.succeeded', timestamp: '2026-12-09T00:00:00Z', business_id: 'b', data: { payment_id: 'pay_1', is_partial: false } }, { id: 'p2' }), deps)
    expect(deps.store.state.payments[0].status).toBe('refunded')

    const broken = makeDeps()
    broken.store.upsertSubscription = async () => { throw new Error('database down') }
    expect((await handleWebhook(signedRequest(subscriptionEvent('subscription.active'), { id: 'p3' }), broken)).status).toBe(500)
    expect(broken.store.state.events.p3.status).toBe('failed')
  })
})

describe('checkout', () => {
  it('requires a signed-in person', async () => {
    const response = await handleCheckout(jsonRequest({ plan: 'pro', interval: 'monthly' }), makeDeps({ user: null }))
    expect(response.status).toBe(401)
  })

  it('refuses the free plan, unknown plans and plans with no product ID', async () => {
    const deps = makeDeps()
    expect((await handleCheckout(jsonRequest({ plan: 'free', interval: 'monthly' }), deps)).status).toBe(400)
    expect((await handleCheckout(jsonRequest({ plan: 'pro', interval: 'weekly' }), deps)).status).toBe(400)
    const notSet = await handleCheckout(jsonRequest({ plan: 'pro', interval: 'annual' }), deps)
    expect(notSet.status).toBe(503)
    expect((await bodyOf(notSet)).error.code).toBe('plan_not_configured')
    expect(deps.dodo.checkoutSessions.create).not.toHaveBeenCalled()
  })

  it('needs a confirmed email', async () => {
    const response = await handleCheckout(jsonRequest({ plan: 'pro', interval: 'monthly' }), makeDeps({ user: { id: USER, email: 'me@example.com', emailConfirmed: false } }))
    expect(response.status).toBe(403)
  })

  it('creates a real checkout session and grants nothing itself', async () => {
    const deps = makeDeps()
    const response = await handleCheckout(jsonRequest({ plan: 'pro', interval: 'monthly' }), deps)
    expect(response.status).toBe(200)
    expect((await bodyOf(response)).url).toMatch(/^https:\/\/test\.checkout/)
    expect(deps.dodo.checkoutSessions.create).toHaveBeenCalledWith({
      product_cart: [{ product_id: 'pdt_pro_m', quantity: 1 }],
      customer: { email: 'me@example.com' },
      metadata: { user_id: USER, plan_id: 'pro', interval: 'monthly' },
      return_url: 'https://app.example.com/billing?checkout=return',
      cancel_url: 'https://app.example.com/pricing?checkout=cancelled',
    })
    expect(deps.store.state.subscriptions).toHaveLength(0)
    expect(deps.store.state.writes).toBe(0)
  })

  it('reuses the Dodo customer and blocks a second subscription', async () => {
    const deps = makeDeps()
    await deps.store.saveCustomer(USER, 'cus_1')
    await handleCheckout(jsonRequest({ plan: 'pro', interval: 'monthly' }), deps)
    expect(deps.dodo.checkoutSessions.create.mock.calls[0][0].customer).toEqual({ customer_id: 'cus_1' })

    await handleWebhook(signedRequest(subscriptionEvent('subscription.active')), deps)
    expect((await handleCheckout(jsonRequest({ plan: 'business', interval: 'monthly' }), deps)).status).toBe(409)
  })
})

describe('managing a subscription', () => {
  async function withActive() {
    const deps = makeDeps()
    await handleWebhook(signedRequest(subscriptionEvent('subscription.active')), deps)
    return deps
  }

  it('changes plan, cancels and resumes through Dodo for the signed-in person', async () => {
    const deps = await withActive()
    expect((await handleChangePlan(jsonRequest({ plan: 'business', interval: 'monthly' }), deps)).status).toBe(202)
    expect(deps.dodo.subscriptions.changePlan).toHaveBeenCalledWith('sub_1', { product_id: 'pdt_biz_m', quantity: 1, proration_billing_mode: 'prorated_immediately' })
    expect((await handleChangePlan(jsonRequest({ plan: 'pro', interval: 'monthly' }), deps)).status).toBe(400) // already on it

    await handleSubscriptionChange(jsonRequest({ action: 'cancel' }), deps)
    expect(deps.dodo.subscriptions.update).toHaveBeenLastCalledWith('sub_1', { cancel_at_next_billing_date: true })
    await handleSubscriptionChange(jsonRequest({ action: 'resume' }), deps)
    expect(deps.dodo.subscriptions.update).toHaveBeenLastCalledWith('sub_1', { cancel_at_next_billing_date: false })
    // The database changes only when Dodo's webhook confirms it.
    expect(deps.store.state.subscriptions[0].cancel_at_period_end).toBe(false)
  })

  it("never lets one person touch or read another person's subscription", async () => {
    const deps = await withActive()
    const stranger = { ...deps, authenticate: async () => ({ id: OTHER, email: 'other@example.com', emailConfirmed: true }) }
    expect((await handleSubscriptionChange(jsonRequest({ action: 'cancel' }), stranger)).status).toBe(404)
    expect((await handleChangePlan(jsonRequest({ plan: 'business', interval: 'monthly' }), stranger)).status).toBe(404)
    expect((await handlePortal(jsonRequest({}), stranger)).status).toBe(404)
    const read = await bodyOf(await handleSubscriptionRead(new Request('https://x/api/subscription'), stranger))
    expect(read.subscription).toBeNull()
    expect(read.payments).toEqual([])
    expect(read.entitlement.planId).toBe('free')
    expect(deps.dodo.subscriptions.update).not.toHaveBeenCalled()
  })

  it('opens the portal for a known customer and exposes only safe fields', async () => {
    const deps = await withActive()
    await handleWebhook(signedRequest(paymentEvent('payment.succeeded'), { id: 'pp' }), deps)
    const portal = await bodyOf(await handlePortal(jsonRequest({}), deps))
    expect(portal.url).toBe('https://portal.example/abc')
    const read = await bodyOf(await handleSubscriptionRead(new Request('https://x/api/subscription'), deps))
    expect(read.entitlement.planId).toBe('pro')
    expect(read.payments[0]).toEqual({ id: 'pay_1', status: 'succeeded', amount: 1900, currency: 'USD', invoiceUrl: 'https://invoice.example/1', date: '2026-12-08T10:00:00Z' })
    expect(JSON.stringify(read)).not.toMatch(/dodo_|user_id|cus_/)
  })

  it('rejects anything that is not signed in', async () => {
    const deps = makeDeps({ user: null })
    for (const handler of [handleChangePlan, handlePortal, handleSubscriptionRead, handleSubscriptionChange]) {
      expect((await handler(jsonRequest({}), deps)).status).toBe(401)
    }
  })
})

describe('database queries', () => {
  it('only name columns that exist in the migration', async () => {
    const { readFileSync } = await import('node:fs')
    const { createStore } = await import('../../api/_lib/supabase.js')
    const sql = [
      readFileSync(new URL('../../supabase/migrations/0001_billing.sql', import.meta.url), 'utf8'),
      readFileSync(new URL('../../supabase/migrations/0005_admin_plan_overrides.sql', import.meta.url), 'utf8'),
    ].join('\n')
    const seen = []
    const rest = { select: async (table, query) => { seen.push({ table, query }); return [] }, rpc: async () => null }
    const store = createStore(rest)
    await store.getPlanOverride(USER)
    await store.getSubscriptions(USER)
    await store.getSubscriptionByDodoId('sub_1')
    await store.getPayments(USER)
    await store.getCustomerId(USER)
    await store.findUserByCustomer('cus_1')
    for (const { table, query } of seen) {
      const block = sql.slice(sql.indexOf(`public.${table} (`))
      const columns = [...query.matchAll(/(?:^|&)(?:order=)?([a-z_]+)(?:=|\.)/g)].map((match) => match[1]).filter((name) => !['limit', 'order'].includes(name))
      for (const column of columns) expect(block.slice(0, block.indexOf(');')), `${table}.${column}`).toContain(column)
    }
  })
})

describe('cross-origin access for the Android app', () => {
  it('allows only the app origin on the api, and answers the permission check', async () => {
    const { readFileSync } = await import('node:fs')
    const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
    const api = config.headers.find((entry) => entry.source === '/api/(.*)')
    const header = (key) => api.headers.find((h) => h.key === key)?.value
    expect(header('Access-Control-Allow-Origin')).toBe('https://localhost')
    expect(header('Access-Control-Allow-Headers')).toContain('Authorization')
    const { OPTIONS } = await import('../../api/subscription.js')
    expect((await OPTIONS()).status).toBe(204)
  })
})

describe('missing build files', () => {
  it('are a real 404, not the app page, and the service worker never keeps HTML for them', async () => {
    const { readFileSync } = await import('node:fs')
    const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
    expect(config.rewrites[0].source).toContain('assets/')
    const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8')
    expect(sw).toContain('text/html')
    expect(sw).not.toContain("tsoma-shell-v1'")
  })
})
