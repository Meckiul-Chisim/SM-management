// Server settings for platform connections. Separate from the billing settings so a
// problem on one side never switches off the other. Nothing here reaches the browser.

import { parseKey } from './crypto.js'
import { PROVIDERS } from './providers.js'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

export function readConnectionsEnv(source = process.env) {
  const missing = []
  const need = (name) => {
    const value = clean(source[name])
    if (!value) missing.push(name)
    return value
  }

  const appUrl = need('APP_URL').replace(/\/+$/, '')
  const supabaseUrl = need('SUPABASE_URL').replace(/\/+$/, '')
  const supabaseServiceKey = need('SUPABASE_SERVICE_ROLE_KEY')
  const rawKey = need('CONNECTIONS_ENCRYPTION_KEY')
  const encryptionKey = parseKey(rawKey)
  const problems = []
  if (rawKey && !encryptionKey) problems.push('CONNECTIONS_ENCRYPTION_KEY must be 32 random bytes in base64 (openssl rand -base64 32).')

  // A platform is "configured" only when its app credentials are present. Others still load,
  // so YouTube not being set up never hides the rest of the Connections page.
  const providers = {}
  for (const [id, provider] of Object.entries(PROVIDERS)) {
    const clientId = clean(source[provider.credentialEnv.clientId]) || (id === 'youtube' ? clean(source.VITE_GOOGLE_CLIENT_ID) : '')
    // Variable names are case-sensitive, so a secret saved as "Google_Client_secret" is accepted too.
    const secretName = provider.credentialEnv.clientSecret
    const clientSecret = clean(source[secretName]) || clean(source[Object.keys(source).find((key) => key.toUpperCase() === secretName) || ''])
    providers[id] = { configured: Boolean(clientId && clientSecret), clientId, clientSecret }
  }

  return {
    ok: missing.length === 0 && problems.length === 0,
    missing,
    problems,
    config: { appUrl, supabaseUrl, supabaseServiceKey, encryptionKey, providers },
  }
}
