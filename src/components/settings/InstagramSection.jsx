import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Link2, Link2Off } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Notice from '../ui/Notice.jsx'
import { connectErrorText, disconnectInstagram, fetchInstagramStatus, startInstagramConnect } from '../../services/publishApi.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'

// Optional Instagram posting. TSOMA asks Instagram only to read the account's name and to publish;
// it never sees the Instagram password. Needs a Professional (Business or Creator) account.
function InstagramSection() {
  const { getToken } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setStatus(await fetchInstagramStatus(await getToken()))
      setError('')
    } catch (caught) {
      setError(caught.message)
    }
  }, [getToken])

  useEffect(() => { load() }, [load])

  // Instagram sends the member back here with ?connected=instagram or ?connect_error=...&platform=instagram
  useEffect(() => {
    if (params.get('platform') !== 'instagram') return
    if (params.get('connected')) toast.show('Instagram posting is on.', 'success')
    else toast.show(connectErrorText(params.get('connect_error')), 'error')
    const next = new URLSearchParams(params)
    next.delete('connected'); next.delete('connect_error'); next.delete('platform')
    setParams(next, { replace: true })
  }, [params, setParams, toast])

  async function connect() {
    setBusy(true)
    try {
      const { url } = await startInstagramConnect(await getToken())
      window.location.assign(url)
    } catch (caught) {
      setBusy(false)
      toast.show(caught.message, 'error')
    }
  }

  async function disconnect() {
    setBusy(true)
    try {
      await disconnectInstagram(await getToken())
      await load()
      toast.show('Instagram posting is off.')
    } catch (caught) {
      toast.show(caught.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const active = status?.status === 'active'
  const reconnect = status?.status === 'needs_reconnect'

  return (
    <Card className="p-5 sm:p-6 xl:col-span-2">
      <h2 className="font-semibold text-ink">Post to Instagram (optional)</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
        Turn this on to post a video from the Content studio to your own Instagram account as a Reel. It works with Professional (Business or Creator) accounts only. Instagram shows you exactly what you are allowing: reading the account name and publishing. Nothing is posted until you press Post on a post, and you can turn it off at any time. To remove TSOMA completely, also remove it in Instagram under Settings, Apps and websites.
      </p>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      {!status && !error && <p className="mt-4 text-sm text-muted" role="status">Loading…</p>}
      {status && !status.available && <Notice tone="info" className="mt-4">Instagram posting is not set up on this server yet.</Notice>}
      {status?.available && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Instagram</p>
            <p className="truncate text-xs text-muted">
              {active && `On, as ${status.accountName}. ${status.postsLeftToday} of ${status.dailyLimit} posts left today.`}
              {reconnect && 'Instagram no longer allows posting from this account. Connect again to keep posting.'}
              {status.status === 'none' && 'Off'}
            </p>
          </div>
          {active && <Button variant="secondary" size="sm" onClick={disconnect} disabled={busy}><Link2Off size={15} aria-hidden="true" /> Turn off</Button>}
          {!active && <Button size="sm" onClick={connect} disabled={busy}><Link2 size={15} aria-hidden="true" /> {reconnect ? 'Reconnect' : 'Connect Instagram'}</Button>}
        </div>
      )}
    </Card>
  )
}

export default InstagramSection
