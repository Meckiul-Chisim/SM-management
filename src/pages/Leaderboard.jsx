import { Crown, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import PlatformName from '../components/ui/PlatformName.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchLeaderboard, refreshViews } from '../services/leaderboardApi.js'
import { compactNumber, fullNumber } from '../utils/leaderboard.js'

const TITLE = 'Leaderboard'
const DESCRIPTION = 'Members ranked by the most views on one YouTube video, read from YouTube.'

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

// Why a pasted video did not count, in plain words.
function problemText(problem) {
  if (problem.reason === 'handle_mismatch') return `A video belongs to the channel @${problem.channelHandle}, which is not the YouTube handle saved under Brands & profiles.`
  if (problem.reason === 'no_channel_handle') return 'A video belongs to a channel with no public handle, so it cannot be matched.'
  return 'A video link could not be found on YouTube. It may be private or removed.'
}

// A signed-in member's own place on the board. Nothing to type: they paste a YouTube link on a
// post, and the views are read from YouTube.
function YourListing({ me, refresh }) {
  const hasViews = me.views > 0
  const problems = refresh?.problems || []
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-base font-semibold text-ink">Your place</h2>
      <p className="mt-1 text-sm text-muted">
        {hasViews
          ? `You appear as ${me.name}. Your top video has ${fullNumber(me.views)} views${me.rank ? ` and ranks #${me.rank}` : ''}.`
          : 'Paste the link of a YouTube video on a post in Content Studio and you will appear on the board.'}
      </p>
      {refresh && refresh.checked && refresh.linked === 0 && (
        <p className="mt-2 text-sm text-muted">None of your posts has a YouTube link yet.</p>
      )}
      {refresh && refresh.checked && refresh.linked > 0 && !refresh.savedHandle && (
        <p className="mt-2 text-sm text-muted">
          Save your YouTube handle under <Link to="/brands" className="font-medium text-brand-700 underline">Brands &amp; profiles</Link> so your videos can be matched to you.
        </p>
      )}
      {problems.map((problem) => <p key={problem.videoId} className="mt-2 text-sm text-muted">{problemText(problem)}</p>)}
      {refresh?.error && <p className="mt-2 text-sm text-danger">{refresh.error}</p>}
    </Card>
  )
}

function Leaderboard() {
  useDocumentTitle(TITLE)
  const { loading, user, getToken } = useAuth()
  const [state, setState] = useState({ status: 'loading', error: '', entries: [], me: null })
  const [refresh, setRefresh] = useState(null)
  const userId = user?.id || ''

  // Anyone can read the board. A signed-in member also gets their own listing back.
  const load = useCallback(async () => {
    try {
      let token = ''
      if (userId) {
        token = await getToken()
        // Read the views of the member's linked videos from YouTube first, so the board is current.
        // A failure here never hides the board itself.
        try { setRefresh(await refreshViews(token)) } catch (failure) { setRefresh({ error: failure.message }) }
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
        Views are read from YouTube for the video link a member pastes on a post. A video counts only when its channel matches the YouTube handle saved in the member's profile. Members appear with that handle, or as a code if they saved none.
      </Notice>

      {state.me && <YourListing me={state.me} refresh={refresh} />}
      {!loading && !user && (
        <Card className="mb-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">Sign in and paste a YouTube link on a post to join the board.</p>
          <div className="flex gap-2"><ButtonLink to="/login?next=/leaderboard">Sign in</ButtonLink><ButtonLink to="/signup?next=/leaderboard" variant="secondary">Create account</ButtonLink></div>
        </Card>
      )}

      {state.status === 'error' && <Notice tone="danger" className="mb-5">{state.error}</Notice>}
      {state.status === 'loading' && <div role="status" aria-label="Loading leaderboard" className="space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>}
      {state.status === 'ready' && state.entries.length === 0 && (
        <EmptyState icon={Trophy} title="Nobody is on the board yet" description="Paste a YouTube video link on a post in Content Studio and you could take the first place." />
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
