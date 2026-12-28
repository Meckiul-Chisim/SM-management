import { Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import CreatorCard from '../components/network/CreatorCard.jsx'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchCreators, fetchFollowing, followCreator, unfollowCreator } from '../services/networkApi.js'

const TITLE = 'Discover creators'

// Creators who chose to have a public profile. Follow the ones you want to keep an eye on.
function Network() {
  useDocumentTitle(TITLE)
  const { getToken } = useAuth()
  const [view, setView] = useState('all')
  const [state, setState] = useState({ loading: true, creators: [], error: '' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (which) => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const token = await getToken()
      const data = which === 'following' ? await fetchFollowing(token) : await fetchCreators(token)
      setState({ loading: false, creators: data.creators || [], error: '' })
    } catch (failure) {
      setState({ loading: false, creators: [], error: failure.message })
    }
  }, [getToken])

  useEffect(() => { load(view) }, [load, view])

  async function toggleFollow(creator) {
    setBusy(true)
    try {
      const token = await getToken()
      await (creator.following ? unfollowCreator(token, creator.handle) : followCreator(token, creator.handle))
      await load(view)
    } catch (failure) {
      setState((current) => ({ ...current, error: failure.message }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title={TITLE}
        eyebrow="Network"
        description="Creators who chose to share a public profile, ranked by the views of their top video."
        actions={<ButtonLink to="/profile" size="sm" variant="secondary">Your profile</ButtonLink>}
      />

      <div className="mb-4 flex gap-2" role="group" aria-label="Show">
        <Button size="sm" variant={view === 'all' ? 'primary' : 'ghost'} aria-pressed={view === 'all'} onClick={() => setView('all')}>Everyone</Button>
        <Button size="sm" variant={view === 'following' ? 'primary' : 'ghost'} aria-pressed={view === 'following'} onClick={() => setView('following')}>Following</Button>
      </div>

      {state.error && <Notice tone="danger" className="mb-4">{state.error}</Notice>}

      {!state.loading && !state.error && state.creators.length === 0 && (
        <EmptyState
          icon={Users}
          title={view === 'following' ? 'You are not following anyone yet' : 'No public profiles yet'}
          description={view === 'following'
            ? 'Open Everyone and follow a creator to see them here.'
            : 'Profiles are optional and off by default. Connect your YouTube channel on the Leaderboard, then switch yours on under Your profile.'}
          action={view === 'following' ? <Button size="sm" onClick={() => setView('all')}>See everyone</Button> : <ButtonLink to="/profile" size="sm">Set up your profile</ButtonLink>}
        />
      )}

      {state.creators.length > 0 && (
        <ul className="grid gap-3" aria-label="Creators">
          {state.creators.map((creator) => (
            <CreatorCard key={creator.handle} creator={creator} busy={busy} onToggleFollow={toggleFollow} />
          ))}
        </ul>
      )}
    </>
  )
}

export default Network
