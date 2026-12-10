import { useCallback, useEffect, useMemo, useState } from 'react'
import { resolveEntitlement } from '../config/plans.js'
import { fetchSubscription } from '../services/billingApi.js'
import { useAuth } from '../hooks/useAuth.js'
import { billingContext } from './billingContext.js'

// Loads the signed-in person's plan from the server. The plan always comes from the server's
// record of verified payments, never from anything the browser says about itself.
export function BillingProvider({ children }) {
  const { configured, user, getToken } = useAuth()
  const userId = user?.id || ''
  const [state, setState] = useState({ status: 'idle', error: '', entitlement: resolveEntitlement(null), subscription: null, payments: [] })

  const refresh = useCallback(async () => {
    if (!userId) return
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    try {
      const data = await fetchSubscription(await getToken())
      setState({ status: 'ready', error: '', entitlement: data.entitlement, subscription: data.subscription, payments: data.payments })
    } catch (error) {
      setState((current) => ({ ...current, status: 'error', error: error.message }))
    }
  }, [userId, getToken])

  useEffect(() => {
    if (userId) refresh()
    // Signing out returns to the free plan.
    else setState({ status: 'idle', error: '', entitlement: resolveEntitlement(null), subscription: null, payments: [] })
  }, [userId, refresh])

  const value = useMemo(() => ({ enforced: configured, ...state, refresh }), [configured, state, refresh])
  return <billingContext.Provider value={value}>{children}</billingContext.Provider>
}
