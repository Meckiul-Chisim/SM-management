// The members leaderboard. Reading it needs no sign-in; a signed-in member also gets
// their own listing back. Changing settings always needs sign-in.

import { call } from './apiCall.js'

// token may be '' for a visitor who is not signed in.
export const fetchLeaderboard = (token = '') => call('/api/leaderboard', token)

export const saveListing = (token, { displayName, hidden }) =>
  call('/api/leaderboard', token, { method: 'POST', body: { displayName, hidden } })
