import { Crown, Trophy } from 'lucide-react'
import { useCallback, useContext, useEffect, useState } from 'react'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import PlatformName from '../components/ui/PlatformName.jsx'
import { WorkspaceContext } from '../context/workspaceContext.js'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchLeaderboard, refreshViews, startChannel, unlinkChannel, verifyChannel } from '../services/leaderboardApi.js'
import { compactNumber, fullNumber } from '../utils/leaderboard.js'
import { savedYouTubeHandle } from '../utils/youtube.js'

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

// The member's own place, and the one-time channel set-up. The set-up has three states:
//   none      enter your @handle
//   pending   put the code in your channel description, then press Verify
//   verified  linked; views are read automatically
function YourListing({ me, token, onChanged, savedHandle }) {
  const channel = me.channel || { status: 'none' }
  // The handle starts as the YouTube handle the member already saved under Brands & profiles.
  const [typed, setTyped] = useState(null)
  const handle = typed ?? savedHandle
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({ tone: '', text: '' })

  async function run(task, onDone) {
    setBusy(true)
    setMessage({ tone: '', text: '' })
    try {
      const result = await task(await token())
      if (onDone) onDone(result)
      await onChanged()
    } catch (failure) {
      setMessage({ tone: 'danger', text: failure.message })
    } finally {
      setBusy(false)
    }
  }

  const hasViews = me.views > 0
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-base font-semibold text-ink">Your place</h2>

      {channel.status === 'verified' && (
        <>
          <p className="mt-1 text-sm text-muted">
            {hasViews
              ? `You appear as ${me.name}. Your most viewed recent video has ${fullNumber(me.views)} views${me.rank ? ` and ranks #${me.rank}` : ''}.`
              : `Your channel @${channel.handle} is linked. It has no public videos with views yet.`}
          </p>
          <Button variant="ghost" size="sm" className="mt-3" disabled={busy} onClick={() => run(unlinkChannel)}>Unlink channel</Button>
        </>
      )}

      {channel.status === 'pending' && (
        <>
          <p className="mt-1 text-sm text-muted">To prove @{channel.handle} is yours, add this code anywhere in your channel description, then press Verify. You can remove it afterwards.</p>
          <p className="mt-3"><code className="rounded-md bg-surface px-2 py-1 text-sm font-semibold text-ink">{channel.code}</code></p>
          <p className="mt-2 text-xs text-muted">YouTube Studio → Customization → Basic info → Description. YouTube can take a minute to show the change.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => run(verifyChannel, (result) => { if (result.verified === false) setMessage({ tone: 'warning', text: 'The code was not found in the channel description yet. Save the description, wait a minute and try again.' }) })}>Verify</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(unlinkChannel)}>Cancel</Button>
          </div>
        </>
      )}

      {channel.status === 'none' && (
        <>
          <p className="mt-1 text-sm text-muted">Link your YouTube channel once and your most viewed recent video is read from YouTube automatically. You prove the channel is yours with a code in its description.</p>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); run((t) => startChannel(t, handle)) }}>
            <label className="min-w-0 flex-1 sm:max-w-xs">
              <span className="mb-1 block text-xs font-medium text-ink">Your YouTube handle</span>
              <input value={handle} onChange={(event) => setTyped(event.target.value)} placeholder="@yourchannel" autoComplete="off" className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-ink" />
            </label>
            <Button type="submit" size="sm" disabled={busy || !handle.trim()}>Get code</Button>
          </form>
          {savedHandle && typed === null && <p className="mt-2 text-xs text-muted">Filled in from the YouTube handle saved in your Brands &amp; profiles. Change it if this is not the channel you want to rank.</p>}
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
  // Visitors have no workspace, so this may be empty. The first YouTube handle saved on any brand.
  const workspace = useContext(WorkspaceContext)
  const savedHandle = savedYouTubeHandle(workspace?.data?.brands)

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
        Views are read from YouTube for the channel a member links once. The member proves the channel is theirs with a code in its description. Members appear with their YouTube handle, or as a code until they link a channel.
      </Notice>

      {state.me && <YourListing me={state.me} token={getToken} onChanged={load} savedHandle={savedHandle} />}
      {!loading && !user && (
        <Card className="mb-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">Sign in and link your YouTube channel to join the board.</p>
          <div className="flex gap-2"><ButtonLink to="/login?next=/leaderboard">Sign in</ButtonLink><ButtonLink to="/signup?next=/leaderboard" variant="secondary">Create account</ButtonLink></div>
        </Card>
      )}

      {state.status === 'error' && <Notice tone="danger" className="mb-5">{state.error}</Notice>}
      {state.status === 'loading' && <div role="status" aria-label="Loading leaderboard" className="space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>}
      {state.status === 'ready' && state.entries.length === 0 && (
        <EmptyState icon={Trophy} title="Nobody is on the board yet" description="Link your YouTube channel above and you could take the first place." />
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
