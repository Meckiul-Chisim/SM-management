import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Link2, Link2Off } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Notice from '../ui/Notice.jsx'
import { connectErrorText, disconnectPublishing, fetchPublishStatus, startPublishConnect } from '../../services/publishApi.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'

// Optional YouTube publishing. Separate from the Leaderboard's read-only connection: this one lets
// TSOMA upload a video to the member's own channel, and only when they press Upload on a post.
// Connecting sends the member to Google's own page. The password is never shared with TSOMA.
function PublishingSection() {
  const { getToken } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setStatus(await fetchPublishStatus(await getToken()))
      setError('')
    } catch (caught) {
      setError(caught.message)
    }
  }, [getToken])

  useEffect(() => { load() }, [load])

  // Google sends the member back here with ?connected=youtube_publish or ?connect_error=...
  useEffect(() => {
    if (params.get('platform') === 'instagram') return // the Instagram card handles that result
    const connected = params.get('connected')
    const problem = params.get('connect_error')
    if (connected !== 'youtube_publish' && !problem) return
    if (connected) toast.show('YouTube publishing is on.', 'success')
    else toast.show(connectErrorText(problem), 'error')
    const next = new URLSearchParams(params)
    next.delete('connected'); next.delete('connect_error')
    setParams(next, { replace: true })
  }, [params, setParams, toast])

  async function connect() {
    setBusy(true)
    try {
      const { url } = await startPublishConnect(await getToken())
      window.location.assign(url)
    } catch (caught) {
      setBusy(false)
      toast.show(caught.message, 'error')
    }
  }

  async function disconnect() {
    setBusy(true)
    try {
      await disconnectPublishing(await getToken())
      await load()
      toast.show('YouTube publishing is off.')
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
      <h2 className="font-semibold text-ink">Publish to YouTube (optional)</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
        Turn this on to upload a post’s video to your own YouTube channel from the Content studio. It asks Google only for permission to upload videos. It cannot read, change or delete your existing videos. Nothing is uploaded until you press Upload on a post, and you can turn it off at any time. This is separate from the Leaderboard’s read-only connection.
      </p>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      {!status && !error && <p className="mt-4 text-sm text-muted" role="status">Loading…</p>}
      {status && !status.available && <Notice tone="info" className="mt-4">Publishing is not set up on this server yet.</Notice>}
      {status?.available && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">YouTube</p>
            <p className="truncate text-xs text-muted">
              {active && `On, as ${status.accountName}. ${status.uploadsLeftToday} of ${status.dailyLimit} uploads left today.`}
              {reconnect && 'Google no longer allows publishing from this account. Connect again to keep uploading.'}
              {status.status === 'none' && 'Off'}
            </p>
          </div>
          {active && <Button variant="secondary" size="sm" onClick={disconnect} disabled={busy}><Link2Off size={15} aria-hidden="true" /> Turn off</Button>}
          {!active && <Button size="sm" onClick={connect} disabled={busy}><Link2 size={15} aria-hidden="true" /> {reconnect ? 'Reconnect' : 'Connect for publishing'}</Button>}
        </div>
      )}
    </Card>
  )
}

export default PublishingSection
