// The connection endpoints' logic. Each function takes a Request and the dependencies
// (database, sign-in check, network) and returns a Response, so tests can run them directly.

import { decrypt, encrypt, signState, verifyState } from './crypto.js'
import { PROVIDERS, UNAVAILABLE } from './providers.js'
import { getPlan, pickEntitlement } from '../../src/config/plans.js'
import { fail, json, readJson, requireUser } from './runtime.js'

const STATE_LIFETIME_MS = 10 * 60 * 1000
const redirectUri = (config) => `${config.appUrl}/api/oauth-callback`

// Read the same verified subscription/manual-grant state used by the billing page.
// Never accept a plan supplied by the browser as proof of entitlement.
async function currentPlanId(deps, userId) {
  const override = await deps.billingStore.getPlanOverride(userId)
  if (override?.active && override.plan_id === 'agency' && (!override.expires_at || new Date(override.expires_at) > new Date(deps.now()))) {
    return 'agency'
  }
  return pickEntitlement(await deps.billingStore.getSubscriptions(userId), new Date(deps.now())).planId
}

function featureDenied() {
  return fail(403, 'feature_not_in_plan', 'YouTube uploads are not included in your current plan. Upgrade your plan to use this feature.')
}

// GET /api/connections -> every platform with its state for this person.
export async function handleConnectionsRead(request, deps) {
  const { user, response } = await requireUser(request, deps)
  if (response) return response
  const saved = await deps.store.list(user.id)
  const platforms = [
    ...Object.entries(PROVIDERS).map(([id, provider]) => {
      const row = saved.find((item) => item.provider === id)
      return {
        id,
        label: provider.label,
        available: deps.config.providers[id]?.configured === true,
        status: row ? row.status : 'not_connected',
        accountName: row?.account_name || '',
        connectedAt: row?.connected_at || null,
        note: deps.config.providers[id]?.configured ? '' : 'The server is missing this platform’s app credentials.',
      }
    }),
    ...Object.entries(UNAVAILABLE).map(([id, note]) => ({ id, label: id[0].toUpperCase() + id.slice(1), available: false, status: 'unavailable', accountName: '', connectedAt: null, note })),
  ]
  return json(200, { platforms })
}

// POST /api/connections  { action: 'start' | 'token' | 'disconnect', provider }
export async function handleConnectionsAction(request, deps) {
  const { user, response } = await requireUser(request, deps)
  if (response) return response
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'Send a JSON body.')
  const provider = PROVIDERS[body.provider]
  const creds = deps.config.providers[body.provider]
  if (!provider) return fail(400, 'unknown_platform', 'This platform cannot be connected yet.')

  if (body.action === 'start') {
    if (!creds?.configured) return fail(503, 'platform_not_configured', `${provider.label} is not set up on this server yet.`)
    const planId = await currentPlanId(deps, user.id)
    if (!getPlan(planId).features.youtubeUpload) return featureDenied()
    const saved = await deps.store.list(user.id)
    const existing = saved.some((item) => item.provider === body.provider)
    const limit = getPlan(planId).limits.connectedAccounts
    if (!existing && limit !== null && saved.length >= limit) {
      return fail(403, 'plan_limit_reached', `Your current plan allows ${limit} connected account(s). Upgrade to connect another account.`)
    }
    const state = signState({ uid: user.id, provider: body.provider, exp: deps.now() + STATE_LIFETIME_MS }, deps.config.encryptionKey)
    return json(200, { url: provider.authUrl({ clientId: creds.clientId, redirectUri: redirectUri(deps.config), state }) })
  }

  const row = await deps.store.get(user.id, body.provider)

  if (body.action === 'token') {
    const planId = await currentPlanId(deps, user.id)
    if (!getPlan(planId).features.youtubeUpload) return featureDenied()
    if (!row) return fail(404, 'not_connected', `${provider.label} is not connected.`)
    if (!creds?.configured) return fail(503, 'platform_not_configured', `${provider.label} is not set up on this server yet.`)
    const refreshToken = decrypt(row.refresh_token_enc, deps.config.encryptionKey)
    const result = await provider.refresh({ refreshToken, clientId: creds.clientId, clientSecret: creds.clientSecret }, deps.fetchImpl)
    if (result.error === 'revoked') {
      await deps.store.setStatus(user.id, body.provider, 'needs_reconnect')
      return fail(409, 'needs_reconnect', `${provider.label} no longer allows access. Connect it again.`)
    }
    if (result.error) return fail(502, 'refresh_failed', `${provider.label} did not respond. Try again in a moment.`)
    return json(200, { accessToken: result.accessToken, expiresIn: result.expiresIn })
  }

  if (body.action === 'disconnect') {
    if (row && creds?.configured) {
      // Tell the platform too, so the saved login stops working everywhere.
      await provider.revoke({ refreshToken: decrypt(row.refresh_token_enc, deps.config.encryptionKey) }, deps.fetchImpl).catch(() => {})
    }
    await deps.store.remove(user.id, body.provider)
    return json(200, { ok: true })
  }

  return fail(400, 'unknown_action', 'Unknown action.')
}

// GET /api/oauth-callback?code=...&state=...  (the platform sends the person's browser here)
// Nobody is "signed in" on this request, so the signed state says who started it.
export async function handleOauthCallback(request, deps) {
  const url = new URL(request.url)
  const back = (query) => new Response(null, { status: 302, headers: { Location: `${deps.config.appUrl}/settings?${query}`, 'Cache-Control': 'no-store' } })

  const state = verifyState(url.searchParams.get('state'), deps.config.encryptionKey, deps.now())
  if (!state) return back('connect_error=expired')
  const provider = PROVIDERS[state.provider]
  const creds = deps.config.providers[state.provider]
  if (!provider || !creds?.configured) return back('connect_error=unavailable')
  if (url.searchParams.get('error')) return back('connect_error=denied')
  const code = url.searchParams.get('code')
  if (!code) return back('connect_error=failed')

  const result = await provider.exchangeCode({ code, clientId: creds.clientId, clientSecret: creds.clientSecret, redirectUri: redirectUri(deps.config) }, deps.fetchImpl)
  if (result.error) return back(`connect_error=${result.error}`)

  // Google only sends a refresh token on a first approval. If this one has none, keep the
  // login we already hold; with neither, the connection cannot last, so refuse it.
  const existing = await deps.store.get(state.uid, state.provider)
  const encrypted = result.refreshToken ? encrypt(result.refreshToken, deps.config.encryptionKey) : existing?.refresh_token_enc
  if (!encrypted) return back('connect_error=no_refresh_token')

  await deps.store.save({
    user_id: state.uid,
    provider: state.provider,
    account_id: result.accountId,
    account_name: result.accountName,
    scopes: result.scopes,
    refresh_token_enc: encrypted,
    status: 'active',
    updated_at: new Date().toISOString(),
  })
  return back(`connected=${state.provider}`)
}
