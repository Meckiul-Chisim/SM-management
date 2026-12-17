import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import { TextField } from '../../components/ui/Field.jsx'
import Notice from '../../components/ui/Notice.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { enabledProviders, PROVIDER_LABELS } from '../../services/authProviders.js'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'

// One form for both modes. Sign-in and sign-up go straight to Supabase; this app never sees
// or stores passwords.
function AuthPage({ mode }) {
  const signingUp = mode === 'signup'
  useDocumentTitle(signingUp ? 'Create account' : 'Sign in')
  const { configured, user, signIn, signUp, signInWithProvider } = useAuth()
  const providers = enabledProviders()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')

  // After signing in, return to where the person was heading (for example a chosen plan).
  const next = params.get('next') && params.get('next').startsWith('/') ? params.get('next') : '/billing'
  if (user) return <Navigate to={next} replace />

  async function continueWith(provider) {
    setError('')
    setBusy(true)
    const result = await signInWithProvider(provider, next)
    // On success the browser leaves for the provider, so only a failure comes back here.
    if (result.error) {
      setBusy(false)
      setError(`${PROVIDER_LABELS[provider]} sign-in is not available right now.`)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!email.trim() || !password) return setError('Enter your email and password.')
    if (signingUp && password.length < 8) return setError('Use a password with at least 8 characters.')
    setBusy(true)
    const result = signingUp ? await signUp(email.trim(), password) : await signIn(email.trim(), password)
    setBusy(false)
    if (result.error) return setError(result.error)
    if (signingUp && result.needsConfirmation) return setSentTo(email.trim())
    navigate(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-md py-10 sm:py-16">
      <div className="mp-banner mp-banner--compact" data-tone="sunset">
        <h1 className="mp-banner__title relative z-[1] text-3xl font-semibold tracking-[-0.03em]">{signingUp ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mp-banner__text relative z-[1] mt-2 text-sm">
          {signingUp ? 'An account lets you subscribe and manage billing.' : 'Sign in to manage your plan.'}
        </p>
      </div>
      <Card className="mt-6 p-5 sm:p-6">
        {!configured ? (
          <Notice tone="info">Accounts are not set up on this site yet, so there is nothing to sign in to. The workspace still works without one.</Notice>
        ) : sentTo ? (
          <Notice tone="success">We sent a confirmation link to {sentTo}. Open it, then come back and sign in.</Notice>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {error && <Notice tone="danger">{error}</Notice>}
            {providers.length > 0 && (
              <>
                <div className="space-y-2">
                  {providers.map((provider) => (
                    <Button key={provider} type="button" variant="secondary" className="w-full" disabled={busy} onClick={() => continueWith(provider)}>
                      Continue with {PROVIDER_LABELS[provider]}
                    </Button>
                  ))}
                </div>
                <p className="text-center text-xs text-muted" aria-hidden="true">or use your email</p>
              </>
            )}
            <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <TextField
              label="Password"
              type="password"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              hint={signingUp ? 'At least 8 characters.' : undefined}
              required
            />
            {!signingUp && <p className="text-right text-sm"><Link className="text-muted underline underline-offset-4 hover:text-ink" to="/forgot-password">Forgot password?</Link></p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in'}</Button>
          </form>
        )}
      </Card>
      <p className="mt-5 text-center text-sm text-muted">
        {signingUp ? 'Already have an account? ' : 'New to Creators Space? '}
        <Link className="font-semibold text-ink underline underline-offset-4" to={signingUp ? `/login${params.toString() ? `?${params}` : ''}` : `/signup${params.toString() ? `?${params}` : ''}`}>
          {signingUp ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </div>
  )
}

export default AuthPage
