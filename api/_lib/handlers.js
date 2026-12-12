// The billing endpoints, written as plain functions: (request, deps) -> Response.
// api/*.js wires them to real services; the tests pass fakes.

import { isBillingInterval, isPaidPlan, pickEntitlement } from '../../src/config/plans.js'
import { productIdFor } from './env.js'
import { fail, json, readJson, requireUser } from './runtime.js'

async function readPlanChoice(request) {
  const body = await readJson(request)
  if (!body) return { response: fail(400, 'bad_request', 'Send a JSON body.') }
  const { plan, interval } = body
  if (!isPaidPlan(plan) || !isBillingInterval(interval)) return { response: fail(400, 'bad_plan', 'Choose a paid plan and a billing interval.') }
  return { plan, interval }
}

const currentEntitlement = async (store, userId) => {
  const override = await store.getPlanOverride(userId)
  if (override?.active && override.plan_id === 'agency' && (!override.expires_at || new Date(override.expires_at) > new Date())) {
    return { planId: 'agency', status: 'admin_granted', cancelsAt: null, graceEndsAt: null, restricted: false, isManual: true }
  }
  return pickEntitlement(await store.getSubscriptions(userId))
}

// The subscription row that can be changed or cancelled right now.
const manageable = (rows) => rows.find((row) => row.status === 'active') || rows.find((row) => row.status === 'past_due') || null

// Starts a real Dodo checkout. Nothing is granted here: the plan only changes when the
// verified webhook arrives after payment.
export async function handleCheckout(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response
  const choice = await readPlanChoice(request)
  if (choice.response) return choice.response

  const productId = productIdFor(deps.config, choice.plan, choice.interval)
  if (!productId) return fail(503, 'plan_not_configured', 'This plan is not available to buy yet.')
  if (!auth.user.emailConfirmed) return fail(403, 'email_not_confirmed', 'Confirm your email address before subscribing.')

  const entitlement = await currentEntitlement(deps.store, auth.user.id)
  if (entitlement.planId !== 'free') return fail(409, 'already_subscribed', 'You already have a paid plan. Change it from the billing page.')

  const customerId = await deps.store.getCustomerId(auth.user.id)
  const session = await deps.dodo.checkoutSessions.create({
    product_cart: [{ product_id: productId, quantity: 1 }],
    customer: customerId ? { customer_id: customerId } : { email: auth.user.email },
    metadata: { user_id: auth.user.id, plan_id: choice.plan, interval: choice.interval },
    return_url: `${deps.config.appUrl}/billing?checkout=return`,
    cancel_url: `${deps.config.appUrl}/pricing?checkout=cancelled`,
  })
  if (!session?.checkout_url) return fail(502, 'checkout_unavailable', 'Checkout could not be started. Please try again.')
  return json(200, { url: session.checkout_url })
}

// Moves an existing subscription to another plan. Dodo applies the change and tells us
// through a webhook, so the new plan appears once that arrives.
export async function handleChangePlan(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response
  const choice = await readPlanChoice(request)
  if (choice.response) return choice.response

  const productId = productIdFor(deps.config, choice.plan, choice.interval)
  if (!productId) return fail(503, 'plan_not_configured', 'This plan is not available yet.')

  const subscription = manageable(await deps.store.getSubscriptions(auth.user.id))
  if (!subscription) return fail(404, 'no_subscription', 'You do not have a subscription to change.')
  if (subscription.product_id === productId) return fail(400, 'same_plan', 'You are already on this plan.')

  await deps.dodo.subscriptions.changePlan(subscription.dodo_subscription_id, {
    product_id: productId,
    quantity: 1,
    proration_billing_mode: 'prorated_immediately',
  })
  return json(202, { requested: true })
}

// Opens Dodo's customer portal (payment method, invoices) for the signed-in person.
export async function handlePortal(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response

  const customerId = await deps.store.getCustomerId(auth.user.id)
  if (!customerId) return fail(404, 'no_customer', 'There is no billing profile yet. It is created with your first purchase.')
  const session = await deps.dodo.customers.customerPortal.create(customerId, { return_url: `${deps.config.appUrl}/billing` })
  if (!session?.link) return fail(502, 'portal_unavailable', 'The billing portal could not be opened.')
  return json(200, { url: session.link })
}

const publicSubscription = (row) => ({
  planId: row.plan_id,
  status: row.status,
  interval: row.billing_interval,
  cancelAtPeriodEnd: row.cancel_at_period_end,
  currentPeriodEnd: row.current_period_end,
  pastDueEndsAt: row.past_due_ends_at,
})

const publicPayment = (row) => ({
  id: row.dodo_payment_id,
  status: row.status,
  amount: row.amount,
  currency: row.currency,
  invoiceUrl: row.invoice_url,
  date: row.dodo_created_at,
})

// What the billing page shows: the current entitlement, the subscription, and payments.
// Only rows belonging to the signed-in person are ever read.
export async function handleSubscriptionRead(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response

  const rows = await deps.store.getSubscriptions(auth.user.id)
  const payments = await deps.store.getPayments(auth.user.id)
  const current = manageable(rows) || rows[0] || null
  return json(200, {
    entitlement: await currentEntitlement(deps.store, auth.user.id),
    subscription: current ? publicSubscription(current) : null,
    payments: payments.map(publicPayment),
  })
}

// Cancels at the end of the paid period, or undoes that. Dodo confirms through a webhook.
export async function handleSubscriptionChange(request, deps) {
  const auth = await requireUser(request, deps)
  if (auth.response) return auth.response
  const body = await readJson(request)
  if (!body || !['cancel', 'resume'].includes(body.action)) return fail(400, 'bad_request', 'Choose cancel or resume.')

  const subscription = manageable(await deps.store.getSubscriptions(auth.user.id))
  if (!subscription) return fail(404, 'no_subscription', 'You do not have an active subscription.')

  await deps.dodo.subscriptions.update(subscription.dodo_subscription_id, { cancel_at_next_billing_date: body.action === 'cancel' })
  return json(202, { requested: true, action: body.action })
}
