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
import { fetchLeaderboard } from '../services/leaderboardApi.js'
import { compactNumber, fullNumber } from '../utils/leaderboard.js'

const TITLE = 'Leaderboard'
const DESCRIPTION = 'Members ranked by the most views on a single post, on any platform.'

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

// A signed-in member's own place on the board. Nothing to fill in: the name is the handle they
// saved under Brands & profiles for the platform of their top post.
function YourListing({ me }) {
  const hasViews = me.views > 0
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-base font-semibold text-ink">Your place</h2>
      <p className="mt-1 text-sm text-muted">
        {hasViews
          ? `You appear as ${me.name}. Your highest post has ${fullNumber(me.views)} views${me.rank ? ` and ranks #${me.rank}` : ''}.`
          : 'Add the views a post got in Content Studio and you will appear on the board.'}
      </p>
      {!me.name.startsWith('@') && (
        <p className="mt-2 text-sm text-muted">
          You show as {me.name} because no profile handle is saved for that platform yet. Add your handle under <Link to="/brands" className="font-medium text-brand-700 underline">Brands &amp; profiles</Link> to appear with it.
        </p>
      )}
    </Card>
  )
}

function Leaderboard() {
  useDocumentTitle(TITLE)
  const { loading, user, getToken } = useAuth()
  const [state, setState] = useState({ status: 'loading', error: '', entries: [], me: null })
  const userId = user?.id || ''

  // Anyone can read the board. A signed-in member also gets their own listing back.
  const load = useCallback(async () => {
    try {
      const data = await fetchLeaderboard(userId ? await getToken() : '')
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
        Views are entered by members on their own posts and are not verified. Members appear with the profile handle they saved, or as a code if they saved none.
      </Notice>

      {state.me && <YourListing me={state.me} />}
      {!loading && !user && (
        <Card className="mb-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">Sign in and add views to your posts to join the board.</p>
          <div className="flex gap-2"><ButtonLink to="/login?next=/leaderboard">Sign in</ButtonLink><ButtonLink to="/signup?next=/leaderboard" variant="secondary">Create account</ButtonLink></div>
        </Card>
      )}

      {state.status === 'error' && <Notice tone="danger" className="mb-5">{state.error}</Notice>}
      {state.status === 'loading' && <div role="status" aria-label="Loading leaderboard" className="space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>}
      {state.status === 'ready' && state.entries.length === 0 && (
        <EmptyState icon={Trophy} title="Nobody is on the board yet" description="Add the views a post got in Content Studio and you could take the first place." />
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
