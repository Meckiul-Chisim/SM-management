// Calls to the creator leaderboard endpoint (api/creators.js).

import { ApiError, call } from './apiCall.js'

export { ApiError as CreatorsError }

export const fetchCreators = (token) => call('/api/creators', token)
export const addCreator = (token, details) => call('/api/creators', token, { method: 'POST', body: { action: 'add', ...details } })
export const refreshCreators = (token) => call('/api/creators', token, { method: 'POST', body: { action: 'refresh' } })
export const recordNumbers = (token, creatorId, numbers) => call('/api/creators', token, { method: 'POST', body: { action: 'record', creatorId, ...numbers } })
export const removeCreator = (token, creatorId) => call('/api/creators', token, { method: 'POST', body: { action: 'remove', creatorId } })
