// Calls to the platform-connection endpoints. The server keeps the saved logins; the
// browser only ever receives a status, a connect address, or a short-lived access token.

import { call } from './apiCall.js'

export const fetchPlatforms = (token) => call('/api/connections', token)
// Returns { url }: the platform's own sign-in page. Send the person there.
export const startConnect = (token, provider) => call('/api/connections', token, { method: 'POST', body: { action: 'start', provider } })
// Returns { accessToken, expiresIn }, valid for about an hour. Keep it in memory only.
export const fetchAccessToken = (token, provider) => call('/api/connections', token, { method: 'POST', body: { action: 'token', provider } })
export const disconnectPlatform = (token, provider) => call('/api/connections', token, { method: 'POST', body: { action: 'disconnect', provider } })

// Plain-language reasons for the ?connect_error= value the server adds when it sends the
// person back to Settings.
export const CONNECT_ERRORS = {
  denied: 'Connection cancelled. Nothing was saved.',
  expired: 'That sign-in link expired. Press Connect and try again.',
  missing_permission: 'The upload permission was not allowed on Google’s screen, so the connection was not saved. Try again and keep every box ticked.',
  no_refresh_token: 'Google did not allow a lasting connection. Remove MultiPublish at myaccount.google.com/permissions, then connect again.',
  unavailable: 'This platform is not set up on the server yet.',
}
export const connectErrorText = (code) => CONNECT_ERRORS[code] || 'The connection could not be completed. Please try again.'
