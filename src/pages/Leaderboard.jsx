import { Crown, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import Button from '../components/ui/Button.jsx'
import { useSearchParams } from 'react-router-dom'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import PlatformName from '../components/ui/PlatformName.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchLeaderboard, refreshViews, startConnect, unlinkChannel } from '../services/leaderboardApi.js'
import { compactNumber, fullNumber } from '../utils/leaderboard.js'

const TITLE = 'Leaderboard'
const DESCRIPTION = 'Members ranked by the views of their most viewed recent YouTube video, read from YouTube.'

// The rank badge. Rank 1 carries a crown.
function Rank({ rank }) {
  if (rank === 1) {
    return (
      <span className="flex size-9 shrink-0 items-center justify-center gap-0.5 rounded-full bg-surface text-sm font-semibold text-ink" aria-label="Rank 1, top of the leaderboard">
        <Crown size={18} className="text-warning" aria-hidden="true" />
      </span>
    )
  }
  return <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-semibold text-ink" aria-label={`Rank ${rank}`}>{rank}</span>
}

// Why Google sent the member back without connecting, in plain words.
const CONNECT_ERRORS = {
  denied: 'You did not allow access, so YouTube was not connected.',
  missing_permission: 'The YouTube permission was not ticked on Google\'s screen, so YouTube was not connected. Try again and keep it ticked.',
  expired: 'That connection attempt took too long. Please try again.',
  no_refresh_token: 'Google did not allow a lasting connection. Remove TSOMA under your Google account\'s third-party access, then try again.',
}
const connectErrorText = (code) => CONNECT_ERRORS[code] || 'YouTube could not be connected. Please try again.'

// The member's own place. Nothing to type: they connect their Google account once with read-only
// YouTube access, and the views of their own channel are read automatically.
function YourListing({ me, token, onChanged, notice }) {
  const channel = me.channel || { status: 'none' }
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(notice || { tone: '', text: '' })

  async function run(task, onDone) {
    setBusy(true)
    setMessage({ tone: '', text: '' })
    try {
      const result = await task(await token())
      if (onDone) await onDone(result)
      else await onChanged()
    } catch (failure) {
      setMessage({ tone: 'danger', text: failure.message })
      setBusy(false)
    }
  }

  const hasViews = me.views > 0
  const connect = (label) => (
    <Button size="sm" disabled={busy} onClick={() => run(startConnect, (result) => { window.location.assign(result.url) })}>{label}</Button>
  )
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-base font-semibold text-ink">Your place</h2>

      {channel.status === 'connected' && (
        <>
          <p className="mt-1 text-sm text-muted">
            {hasViews
              ? `You appear as ${me.name}. Your most viewed recent video has ${fullNumber(me.views)} views${me.rank ? ` and ranks #${me.rank}` : ''}.`
              : 'YouTube is connected. No public videos with views were found on your channel yet.'}
          </p>
          <Button variant="ghost" size="sm" className="mt-3" disabled={busy} onClick={() => run(unlinkChannel)}>Disconnect YouTube</Button>
        </>
      )}

      {channel.status === 'needs_reconnect' && (
        <>
          <p className="mt-1 text-sm text-muted">Google no longer accepts the saved YouTube connection, so your views cannot be updated. Connect again to keep your place.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {connect('Reconnect YouTube')}
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(unlinkChannel)}>Disconnect</Button>
          </div>
        </>
      )}

      {channel.status === 'none' && (
        <>
          <p className="mt-1 text-sm text-muted">Connect your YouTube account once and your most viewed recent video is read automatically. TSOMA only gets read-only access to your channel&apos;s public numbers. It cannot post, edit or delete anything.</p>
          <div className="mt-3">{connect('Connect YouTube')}</div>
        </>
      )}

      {message.text && <p className={`mt-3 text-sm ${message.tone === 'danger' ? 'text-danger' : 'text-muted'}`}>{message.text}</p>}
    </Card>
  )
}

function Leaderboard() {
  useDocumentTitle(TITLE)
  const { loading, user, getToken } = useAuth()
  const [state, setState] = useState({ status: 'loading', error: '', entries: [], me: null })
  const userId = user?.id || ''
  // Google sends the member back here with ?connected=youtube or ?connect_error=...
  const [params, setParams] = useSearchParams()
  const [notice] = useState(() => {
    if (params.get('connected')) return { tone: 'ok', text: 'YouTube connected. Your views are being read now.' }
    if (params.get('connect_error')) return { tone: 'danger', text: connectErrorText(params.get('connect_error')) }
    return null
  })
  useEffect(() => {
    if (params.get('connected') || params.get('connect_error')) setParams({}, { replace: true })
  }, [params, setParams])

  // Anyone can read the board. A signed-in member also gets their own listing back.
  const load = useCallback(async () => {
    try {
      let token = ''
      if (userId) {
        token = await getToken()
        // Read the linked channel's views from YouTube first, so the board is current.
        // A failure here never hides the board itself.
        try { await refreshViews(token) } catch { /* the board below still loads */ }
      }
      const data = await fetchLeaderboard(token)
      setState({ status: 'ready', error: '', entries: data.entries || [], me: data.me || null })
    } catch (failure) {
      setState((current) => ({ ...current, status: 'error', error: failure.message }))
    }
  }, [userId, getToken])

  useEffect(() => {
    if (!loading) load()
  }, [loading, load])

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <Notice tone="info" className="mb-5">
        Views are read from YouTube for the channel of the Google account a member connects, with read-only access. Members appear with their YouTube handle, or as a code until they connect.
      </Notice>

      {state.me && <YourListing me={state.me} token={getToken} onChanged={load} notice={notice} />}
      {!loading && !user && (
        <Card className="mb-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">Sign in and connect your YouTube account to join the board.</p>
          <div className="flex gap-2"><ButtonLink to="/login?next=/leaderboard">Sign in</ButtonLink><ButtonLink to="/signup?next=/leaderboard" variant="secondary">Create account</ButtonLink></div>
        </Card>
      )}

      {state.status === 'error' && <Notice tone="danger" className="mb-5">{state.error}</Notice>}
      {state.status === 'loading' && <div role="status" aria-label="Loading leaderboard" className="space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>}
      {state.status === 'ready' && state.entries.length === 0 && (
        <EmptyState icon={Trophy} title="Nobody is on the board yet" description="Connect your YouTube account and you could take the first place." />
      )}
      {state.entries.length > 0 && (
        <ol className="stagger space-y-3" aria-label="Leaderboard">
          {state.entries.map((entry) => (
            <li key={entry.code}>
              <Card as="article" className="flex items-center gap-4 p-4">
                <Rank rank={entry.rank} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-semibold text-ink">{entry.name}</h3>
                  {entry.platform && <p className="mt-0.5 text-sm text-muted"><PlatformName platform={entry.platform} /></p>}
                </div>
                <p className="text-right">
                  <span className="block text-lg font-semibold text-ink" title={fullNumber(entry.views)}>{compactNumber(entry.views)}</span>
                  <span className="block text-xs text-muted">views</span>
                </p>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export default Leaderboard
