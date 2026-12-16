// Turns a verified Dodo webhook into database changes.
//
// Rules this file keeps:
//  - Nothing is written until the signature has been verified by the Dodo SDK.
//  - The same webhook-id is never applied twice (beginEvent reports duplicates).
//  - An older event never overwrites a newer one (last_event_at is compared).
//  - Access to a paid plan comes only from a subscription row written here.

import { planForProduct } from './env.js'
import { fail, json } from './runtime.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SUBSCRIPTION_EVENTS = new Set([
  'subscription.active',
  'subscription.updated',
  'subscription.on_hold',
  'subscription.past_due',
  'subscription.paused',
  'subscription.unpaused',
  'subscription.renewed',
  'subscription.plan_changed',
  'subscription.cancelled',
  'subscription.failed',
  'subscription.expired',
  'subscription.update_payment_method',
])

const PAYMENT_STATUS = {
  'payment.succeeded': 'succeeded',
  'payment.failed': 'failed',
  'payment.cancelled': 'cancelled',
  'payment.processing': 'processing',
}

// Works out which of our people a Dodo object belongs to. In order of trust:
//  1. the user_id we attached to the checkout ourselves,
//  2. a Dodo customer we have already linked to a person,
//  3. the customer's email, but only if that email is confirmed on a Creators Space account.
async function resolveUser(data, store) {
  const fromMetadata = data?.metadata?.user_id
  if (typeof fromMetadata === 'string' && UUID.test(fromMetadata)) return fromMetadata

  const customerId = data?.customer?.customer_id
  if (customerId) {
    const linked = await store.findUserByCustomer(customerId)
    if (linked) return linked
  }
  const email = data?.customer?.email
  if (email) return store.findUserByConfirmedEmail(email)
  return null
}

async function applySubscription(event, { store, config }) {
  const data = event.data
  const dodoSubscriptionId = data.subscription_id
  if (!dodoSubscriptionId) return { status: 'ignored' }

  const existing = await store.getSubscriptionByDodoId(dodoSubscriptionId)
  if (existing?.last_event_at && new Date(existing.last_event_at) > new Date(event.timestamp)) {
    return { status: 'ignored', userId: existing.user_id } // an older event arriving late
  }

  const userId = existing?.user_id || (await resolveUser(data, store))
  if (!userId) return { status: 'unmatched' }

  const match = planForProduct(config, data.product_id)
  const customerId = data.customer?.customer_id || null
  if (customerId) await store.saveCustomer(userId, customerId)

  await store.upsertSubscription({
    user_id: userId,
    dodo_subscription_id: dodoSubscriptionId,
    dodo_customer_id: customerId,
    product_id: data.product_id || null,
    // A product we do not recognise grants nothing: "unknown" is not a paid plan.
    plan_id: match?.planId || 'unknown',
    billing_interval: match?.interval || null,
    status: data.status,
    cancel_at_period_end: Boolean(data.cancel_at_next_billing_date),
    current_period_end: data.next_billing_date || null,
    past_due_ends_at: data.past_due_ends_at || null,
    last_event_at: event.timestamp,
    updated_at: new Date().toISOString(),
  })
  return { status: 'processed', userId }
}

async function applyPayment(event, { store }) {
  const data = event.data
  if (!data.payment_id) return { status: 'ignored' }
  const userId = await resolveUser(data, store)
  if (!userId) return { status: 'unmatched' }

  const status = PAYMENT_STATUS[event.type]
  if (data.customer?.customer_id) await store.saveCustomer(userId, data.customer.customer_id)
  await store.upsertPayment({
    dodo_payment_id: data.payment_id,
    user_id: userId,
    dodo_subscription_id: data.subscription_ids?.[0] || null,
    status,
    amount: Number.isFinite(data.total_amount) ? data.total_amount : null,
    currency: data.currency || null,
    invoice_url: data.invoice_url || null,
    failure_message: status === 'failed' ? data.error_message || null : null,
    dodo_created_at: data.created_at || event.timestamp,
  })
  return { status: 'processed', userId }
}

async function applyRefund(event, { store }) {
  const data = event.data
  if (!data.payment_id) return { status: 'ignored' }
  await store.updatePaymentStatus(data.payment_id, data.is_partial ? 'partially_refunded' : 'refunded')
  return { status: 'processed' }
}

export async function applyEvent(event, deps) {
  if (SUBSCRIPTION_EVENTS.has(event.type)) return applySubscription(event, deps)
  if (PAYMENT_STATUS[event.type]) return applyPayment(event, deps)
  if (event.type === 'refund.succeeded') return applyRefund(event, deps)
  return { status: 'ignored' }
}

export async function handleWebhook(request, deps) {
  // The signature covers the exact bytes Dodo sent, so read the body as raw text.
  const body = await request.text()
  const headers = {
    'webhook-id': request.headers.get('webhook-id') || '',
    'webhook-signature': request.headers.get('webhook-signature') || '',
    'webhook-timestamp': request.headers.get('webhook-timestamp') || '',
  }
  if (!headers['webhook-id'] || !headers['webhook-signature'] || !headers['webhook-timestamp']) {
    return fail(400, 'missing_headers', 'Missing webhook headers.')
  }

  let event
  try {
    // Verifies the signature with DODO_PAYMENTS_WEBHOOK_KEY and rejects stale timestamps.
    event = deps.dodo.webhooks.unwrap(body, { headers })
  } catch {
    return fail(401, 'invalid_signature', 'Signature verification failed.')
  }

  const webhookId = headers['webhook-id']
  const { duplicate } = await deps.store.beginEvent(webhookId, event.type)
  if (duplicate) return json(200, { received: true, duplicate: true })

  try {
    const result = await applyEvent(event, deps)
    await deps.store.finishEvent(webhookId, {
      status: result.status,
      userId: result.userId || null,
      error: result.status === 'unmatched' ? 'No Creators Space account matched this customer.' : null,
    })
    return json(200, { received: true, result: result.status })
  } catch (error) {
    await deps.store.finishEvent(webhookId, { status: 'failed', error: error?.message }).catch(() => {})
    // A non-2xx answer makes Dodo retry later, which is what we want for a temporary failure.
    return fail(500, 'processing_failed', 'Could not process the event.')
  }
}
