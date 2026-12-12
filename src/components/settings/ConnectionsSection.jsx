import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Link2, Link2Off } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Notice from '../ui/Notice.jsx'
import { connectErrorText, disconnectPlatform, fetchPlatforms, startConnect } from '../../services/connectionsApi.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'

// Your platform accounts. Connecting sends you to the platform's own sign-in page; we never
// see your password. The server keeps the saved login (encrypted) and gives the browser a
// short-lived token only while an upload runs.
function ConnectionsSection({ onLoaded }) {
  const { getToken } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [platforms, setPlatforms] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('') // id of the platform being changed

  const load = useCallback(async () => {
    try {
      const data = await fetchPlatforms(await getToken())
      setPlatforms(data.platforms)
      setError('')
      onLoaded?.(data.platforms)
    } catch (caught) {
      setError(caught.message)
      onLoaded?.(null)
    }
  }, [getToken, onLoaded])

  useEffect(() => { load() }, [load])

  // The server sends the person back here with ?connected= or ?connect_error=.
  useEffect(() => {
    const connected = params.get('connected')
    const problem = params.get('connect_error')
    if (!connected && !problem) return
    if (connected) toast.show('Connected.', 'success')
    else toast.show(connectErrorText(problem), 'error')
    const next = new URLSearchParams(params)
    next.delete('connected'); next.delete('connect_error')
    setParams(next, { replace: true })
  }, [params, setParams, toast])

  async function connect(id) {
    setBusy(id)
    try {
      const { url } = await startConnect(await getToken(), id)
      window.location.assign(url)
    } catch (caught) {
      setBusy('')
      toast.show(caught.message, 'error')
    }
  }

  async function disconnect(id) {
    setBusy(id)
    try {
      await disconnectPlatform(await getToken(), id)
      await load()
      toast.show('Disconnected.')
    } catch (caught) {
      toast.show(caught.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <Card className="p-5 sm:p-6 xl:col-span-2">
      <h2 className="font-semibold text-ink">Connected accounts</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
        YouTube is currently the only available connection for publishing. Connect your channel here, then upload videos from the Content studio. Other providers may be listed for visibility, but they are not connectable yet. You approve access on the platform’s own page; your password is never shared with us, and you can disconnect at any time.
      </p>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      {!platforms && !error && <p className="mt-4 text-sm text-muted" role="status">Loading…</p>}
      {platforms && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {platforms.map((platform) => (
            <li key={platform.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{platform.label}</p>
                <p className="truncate text-xs text-muted">
                  {platform.status === 'active' && `Connected as ${platform.accountName}`}
                  {platform.status === 'needs_reconnect' && 'Access was removed. Connect again to keep uploading.'}
                  {platform.status === 'not_connected' && (platform.available ? 'Not connected' : platform.note)}
                  {platform.status === 'unavailable' && `Not available yet. ${platform.note}`}
                </p>
              </div>
              {platform.status === 'active' && platform.id === 'youtube' && (
                <Button variant="secondary" size="sm" onClick={() => connect(platform.id)} disabled={busy === platform.id}><Link2 size={15} aria-hidden="true" /> Update permissions</Button>
              )}
              {platform.status === 'active' && (
                <Button variant="secondary" size="sm" onClick={() => disconnect(platform.id)} disabled={busy === platform.id}><Link2Off size={15} aria-hidden="true" /> Disconnect</Button>
              )}
              {(platform.status === 'not_connected' || platform.status === 'needs_reconnect') && platform.available && (
                <Button size="sm" onClick={() => connect(platform.id)} disabled={busy === platform.id}><Link2 size={15} aria-hidden="true" /> {platform.status === 'needs_reconnect' ? 'Reconnect' : 'Connect'}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default ConnectionsSection
