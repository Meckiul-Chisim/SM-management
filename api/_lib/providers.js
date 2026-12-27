// Google sign-in for the one thing TSOMA reads from a member's YouTube account: the views of
// their own channel's public videos. The permission asked for is READ-ONLY (youtube.readonly);
// TSOMA cannot upload, edit or delete anything on a member's channel.

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_PROFILE = 'https://openidconnect.googleapis.com/v1/userinfo'
export const YOUTUBE_READ_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'

async function postForm(url, fields, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  })
  const body = await response.json().catch(() => ({}))
  return { ok: response.ok, status: response.status, body }
}

export const youtube = {
  // Where to send the person to approve access. "offline" + "consent" make Google return a
  // refresh token, which is what lets the server keep reading views without them signing in again.
  authUrl({ clientId, redirectUri, state }) {
    const url = new URL(GOOGLE_AUTH)
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: `openid email ${YOUTUBE_READ_SCOPE}`,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'false',
      state,
    }).toString()
    return url.toString()
  },

  // Trades the one-time code for tokens. Refuses the connection if the person unticked the
  // YouTube permission on Google's screen, since it would look fine and then never work.
  async exchangeCode({ code, clientId, clientSecret, redirectUri }, fetchImpl) {
    const token = await postForm(GOOGLE_TOKEN, { code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }, fetchImpl)
    if (!token.ok || !token.body.access_token) return { error: 'exchange_failed' }
    if (!String(token.body.scope || '').split(' ').includes(YOUTUBE_READ_SCOPE)) return { error: 'missing_permission' }
    const profileResponse = await fetchImpl(GOOGLE_PROFILE, { headers: { Authorization: `Bearer ${token.body.access_token}` } })
    const profile = profileResponse.ok ? await profileResponse.json().catch(() => ({})) : {}
    return {
      refreshToken: token.body.refresh_token || '',
      scopes: String(token.body.scope || ''),
      accountId: String(profile.sub || ''),
      accountName: String(profile.email || 'Google account').slice(0, 200),
    }
  },

  // A short-lived access token from the stored refresh token.
  async refresh({ refreshToken, clientId, clientSecret }, fetchImpl) {
    const result = await postForm(GOOGLE_TOKEN, { refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' }, fetchImpl)
    if (result.ok && result.body.access_token) return { accessToken: result.body.access_token }
    // invalid_grant = access was removed, or Google's 7-day limit for apps in testing mode.
    return { error: result.body?.error === 'invalid_grant' ? 'revoked' : 'refresh_failed' }
  },

  async revoke({ refreshToken }, fetchImpl) {
    await postForm(GOOGLE_REVOKE, { token: refreshToken }, fetchImpl).catch(() => {})
  },
}
