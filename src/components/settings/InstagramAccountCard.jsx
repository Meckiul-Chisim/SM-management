import { useCallback, useEffect, useState } from 'react'
import { Instagram, RefreshCw, Unplug } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Notice from '../ui/Notice.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { call } from '../../services/apiCall.js'

function InstagramAccountCard() {
  const { user, getToken } = useAuth()
  const [account, setAccount] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const result = await call('/api/instagram', await getToken(), { method: 'POST', body: { action: 'status' } })
      setAccount(result.account || null)
    } catch (err) {
      setError(err.message || 'Could not check the Instagram connection.')
    } finally {
      setLoading(false)
    }
  }, [user, getToken])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('instagram') || params.has('instagram_error')) {
      if (params.get('instagram') === 'connected') setError('')
      else setError('Instagram could not be connected. Check the Meta app settings and permissions, then try again.')
      params.delete('instagram')
      params.delete('instagram_error')
      const query = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
      refresh()
    }
  }, [refresh])

  async function connect() {
    setLoading(true)
    setError('')
    try {
      const result = await call('/api/instagram', await getToken(), {
        method: 'POST', body: { action: 'connect', origin: window.location.origin },
      })
      window.location.assign(result.url)
    } catch (err) {
      setError(err.message || 'Instagram connection is not configured yet.')
      setLoading(false)
    }
  }

  async function disconnect() {
    setLoading(true)
    try {
      await call('/api/instagram', await getToken(), { method: 'POST', body: { action: 'disconnect' } })
      setAccount(null)
    } catch (err) {
      setError(err.message || 'Could not disconnect Instagram.')
    } finally {
      setLoading(false)
    }
  }

  if (!user) return null

  return (
    <Card className="p-5 sm:p-6 xl:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-800"><Instagram size={19} aria-hidden="true" /></span>
          <div>
            <h2 className="font-semibold text-ink">Instagram publishing</h2>
            <p className="mt-1 text-sm leading-6 text-muted">Connect an Instagram Business or Creator account to publish image posts and Reels from TSOMA.</p>
            {account?.username && <p className="mt-2 text-sm font-medium text-ink">@{account.username} · {account.status === 'active' ? 'Connected' : 'Reconnect required'}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {account?.status === 'active' ? (
            <>
              <Button variant="secondary" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={14} aria-hidden="true" /> Refresh</Button>
              <Button variant="secondary" size="sm" onClick={disconnect} disabled={loading}><Unplug size={14} aria-hidden="true" /> Disconnect</Button>
            </>
          ) : (
            <Button size="sm" onClick={connect} disabled={loading}><Instagram size={15} aria-hidden="true" /> Connect Instagram</Button>
          )}
        </div>
      </div>
      {error && <div className="mt-4"><Notice tone="warning">{error}</Notice></div>}
      <p className="mt-4 text-xs leading-5 text-muted">Only professional accounts are supported. Meta app credentials and publishing permissions must be configured by the TSOMA owner. Your access token is encrypted on the server and is never exposed to the browser.</p>
    </Card>
  )
}

export default InstagramAccountCard
