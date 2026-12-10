import { createContext } from 'react'
import { resolveEntitlement } from '../config/plans.js'

export const billingContext = createContext({
  enforced: false,
  status: 'idle',
  error: '',
  entitlement: resolveEntitlement(null),
  subscription: null,
  payments: [],
  refresh: async () => {},
})
