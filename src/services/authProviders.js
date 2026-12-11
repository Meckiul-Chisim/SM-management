// Which "Continue with…" buttons to show. Each provider must first be switched on in Supabase
// (Authentication -> Providers); only then add its id to VITE_AUTH_PROVIDERS, for example
// VITE_AUTH_PROVIDERS=google,github. With nothing set, only email and password are offered.

export const PROVIDER_LABELS = {
  google: 'Google',
  github: 'GitHub',
  azure: 'Microsoft',
  apple: 'Apple',
  facebook: 'Facebook',
  twitter: 'X',
  linkedin_oidc: 'LinkedIn',
  discord: 'Discord',
}

export function enabledProviders(raw = import.meta.env?.VITE_AUTH_PROVIDERS) {
  return String(raw || '')
    .split(',')
    .map((id) => id.trim().toLowerCase())
    .filter((id, index, all) => PROVIDER_LABELS[id] && all.indexOf(id) === index)
}
