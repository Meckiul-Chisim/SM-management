import { useContext } from 'react'
import { billingContext } from '../context/billingContext.js'
import { getLimit, hasFeature, isWithinLimit } from '../config/plans.js'

// The current plan and what it allows. Limits are only enforced when accounts are set up;
// otherwise the app is an open local workspace and everything is allowed.
export function useBilling() {
  const billing = useContext(billingContext)
  const planId = billing.entitlement.planId
  return {
    ...billing,
    planId,
    canUse: (feature) => !billing.enforced || hasFeature(planId, feature),
    canAdd: (limitKey, used) => !billing.enforced || isWithinLimit(planId, limitKey, used),
    limitFor: (limitKey) => getLimit(planId, limitKey),
  }
}
