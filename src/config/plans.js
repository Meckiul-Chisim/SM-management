// The one place that defines plans. The pricing page, the billing page, checkout and the
// feature limits inside the app all read from here, so they cannot disagree.
//
// To change a plan: edit this file. Nothing else needs touching, except the product ID of a
// paid plan, which lives in your hosting environment (see docs/billing-setup.md).
//
// Prices: the real price a customer pays is the one set on the product in your Dodo
// Payments dashboard. `displayPrice` below is only the text shown on the pricing page. It is
// left empty on purpose until you decide your prices; the page then shows "Set at checkout"
// instead of a number, so the site never advertises a price you have not chosen.
//
// This file is shared by the browser and the server. It holds no secrets and no product IDs.

export const BILLING_INTERVALS = ['monthly', 'annual']

export const PLAN_ORDER = ['free', 'creator', 'pro', 'business', 'agency']

// `limit: null` means unlimited.
export const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Plan and organise your content for one brand.',
    paid: false,
    displayPrice: { monthly: '0', annual: '0' },
    limits: { brands: 1, postsPerMonth: 20, connectedAccounts: 0 },
    features: { youtubeUpload: false, backups: true, prioritySupport: false },
  },
  // The limits of Creator and Agency are starting points. Change them to what you want to sell.
  creator: {
    id: 'creator',
    name: 'Creator',
    tagline: 'For solo creators growing a first audience.',
    paid: true,
    displayPrice: { monthly: '₹399', annual: '' },
    limits: { brands: 2, postsPerMonth: 60, connectedAccounts: 3 },
    features: { youtubeUpload: true, backups: true, prioritySupport: false },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'For creators managing a larger content pipeline.',
    paid: true,
    highlighted: true,
    displayPrice: { monthly: '₹899', annual: '' },
    limits: { brands: 5, postsPerMonth: 200, connectedAccounts: 5 },
    features: { youtubeUpload: true, backups: true, prioritySupport: false },
  },
  business: {
    id: 'business',
    name: 'Business',
    tagline: 'For growing businesses organising multiple brands.',
    paid: true,
    displayPrice: { monthly: '₹1,999', annual: '' },
    limits: { brands: null, postsPerMonth: null, connectedAccounts: null },
    features: { youtubeUpload: true, backups: true, prioritySupport: false },
  },
  agency: {
    id: 'agency',
    name: 'Agency',
    tagline: 'For agencies running many client brands.',
    paid: true,
    displayPrice: { monthly: '₹4,999', annual: '' },
    limits: { brands: null, postsPerMonth: null, connectedAccounts: null },
    features: { youtubeUpload: true, backups: true, prioritySupport: false },
  },
}

// What each limit and feature is called on screen.
export const LIMIT_LABELS = {
  brands: 'Brands',
  postsPerMonth: 'Posts per month',
  connectedAccounts: 'Connected accounts (YouTube only today)',
}

// "1 brand", "5 brands", "Unlimited brands".
const SINGULAR = { brands: 'brand', postsPerMonth: 'post per month', connectedAccounts: 'connected account' }
export function limitText(key, limit) {
  const label = LIMIT_LABELS[key].toLowerCase()
  if (limit === null) return `Unlimited ${label}`
  if (limit === 0) return `No ${label}`
  return `${limit} ${limit === 1 ? SINGULAR[key] : label}`
}

export const FEATURE_LABELS = {
  youtubeUpload: 'Upload to YouTube from the studio',
  backups: 'Backup and restore',
  prioritySupport: 'Priority support (contact channel not yet available)',
}

export const DEFAULT_PLAN_ID = 'free'

export const getPlan = (planId) => PLANS[planId] || PLANS[DEFAULT_PLAN_ID]

export const isPaidPlan = (planId) => Boolean(PLANS[planId]?.paid)

export const isBillingInterval = (value) => BILLING_INTERVALS.includes(value)

export function getLimit(planId, key) {
  const limits = getPlan(planId).limits
  return key in limits ? limits[key] : 0
}

export function hasFeature(planId, key) {
  return Boolean(getPlan(planId).features[key])
}

// True when `used` is still below the plan's limit for `key`.
export function isWithinLimit(planId, key, used) {
  const limit = getLimit(planId, key)
  return limit === null || used < limit
}

export function describeLimit(limit) {
  return limit === null ? 'Unlimited' : String(limit)
}

export function priceLabel(planId, interval) {
  const value = getPlan(planId).displayPrice?.[interval]
  if (value === '0') return 'Free'
  return value ? String(value) : ''
}

// ---------------------------------------------------------------------------------------
// Subscription state -> what the person is allowed to use.
//
// A subscription row is written only by the verified Dodo webhook (see api/webhook.js). Access
// comes from that row and nothing else. Coming back from checkout does not grant anything.
// ---------------------------------------------------------------------------------------

// Dodo subscription statuses: pending, active, on_hold, paused, cancelled, failed, expired,
// past_due.
export function resolveEntitlement(subscription, now = new Date()) {
  const free = { planId: DEFAULT_PLAN_ID, status: 'none', cancelsAt: null, graceEndsAt: null, restricted: false }
  if (!subscription || !isPaidPlan(subscription.plan_id)) return free

  const base = {
    planId: subscription.plan_id,
    status: subscription.status,
    cancelsAt: subscription.cancel_at_period_end ? subscription.current_period_end || null : null,
    graceEndsAt: null,
    restricted: false,
  }

  switch (subscription.status) {
    case 'active':
      return base
    case 'past_due': {
      // The renewal failed. Access continues until the grace period Dodo reports has ended.
      const ends = subscription.past_due_ends_at ? new Date(subscription.past_due_ends_at) : null
      if (ends && !Number.isNaN(ends.getTime()) && ends > now) return { ...base, graceEndsAt: subscription.past_due_ends_at }
      return { ...free, status: 'past_due', restricted: true }
    }
    case 'on_hold':
    case 'paused':
      // Payment failed or the plan is paused: back to the free plan until it is fixed.
      return { ...free, status: subscription.status, restricted: true }
    default:
      // cancelled, expired, failed, pending
      return { ...free, status: subscription.status }
  }
}

// When a person holds several subscription rows (for example an old cancelled one and a new
// active one), the best current entitlement wins.
export function pickEntitlement(subscriptions, now = new Date()) {
  const rows = Array.isArray(subscriptions) ? subscriptions : []
  // A paid plan beats free. Among free results, a "payment problem" one beats plain free so
  // the person is still told why they were moved down.
  const rank = (entitlement) => PLAN_ORDER.indexOf(entitlement.planId) * 10 + (entitlement.restricted ? 1 : 0)
  return rows
    .map((row) => resolveEntitlement(row, now))
    .reduce((best, current) => (rank(current) > rank(best) ? current : best), resolveEntitlement(null, now))
}

// The plans a given plan can move to, for upgrade and downgrade buttons.
export function planDirection(fromPlanId, toPlanId) {
  const from = PLAN_ORDER.indexOf(fromPlanId)
  const to = PLAN_ORDER.indexOf(toPlanId)
  if (from === to) return 'same'
  return to > from ? 'upgrade' : 'downgrade'
}
