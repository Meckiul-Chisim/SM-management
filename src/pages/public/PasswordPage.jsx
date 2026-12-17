import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import { TextField } from '../../components/ui/Field.jsx'
import Notice from '../../components/ui/Notice.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'

// "forgot": ask for an email and send a reset link.
// "reset": the page that link opens. Supabase signs the person in briefly so a new password
// can be saved.
function PasswordPage({ mode }) {
  const resetting = mode === 'reset'
  useDocumentTitle(resetting ? 'Choose a new password' : 'Reset password')
  const { configured, user, resetPassword, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (resetting && password.length < 8) return setError('Use a password with at least 8 characters.')
    if (!resetting && !email.trim()) return setError('Enter your email address.')
    setBusy(true)
    const result = resetting ? await updatePassword(password) : await resetPassword(email.trim())
    setBusy(false)
    if (result.error) return setError(result.error)
    if (resetting) navigate('/billing', { replace: true })
    else setSent(true)
  }

  let body
  if (!configured) body = <Notice tone="info">Accounts are not set up on this site yet.</Notice>
  else if (sent) body = <Notice tone="success">If an account exists for {email.trim()}, a reset link is on its way. It can take a few minutes.</Notice>
  else if (resetting && !user) body = <Notice tone="warning">This reset link is not valid or has expired. <Link className="underline underline-offset-4" to="/forgot-password">Request a new one.</Link></Notice>
  else {
    body = (
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <Notice tone="danger">{error}</Notice>}
        {resetting ? (
          <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} hint="At least 8 characters." required />
        ) : (
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        )}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : resetting ? 'Save new password' : 'Send reset link'}</Button>
      </form>
    )
  }

  return (
    <div className="mx-auto max-w-md py-10 sm:py-16">
      <div className="mp-banner mp-banner--compact" data-tone="sunset">
        <h1 className="mp-banner__title relative z-[1] text-3xl font-semibold tracking-[-0.03em]">{resetting ? 'Choose a new password' : 'Reset your password'}</h1>
      </div>
      <Card className="mt-6 p-5 sm:p-6">{body}</Card>
      <p className="mt-5 text-center text-sm text-muted"><Link className="font-semibold text-ink underline underline-offset-4" to="/login">Back to sign in</Link></p>
    </div>
  )
}

export default PasswordPage
