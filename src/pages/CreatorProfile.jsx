import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchCreator, followCreator, reportCreator, unfollowCreator } from '../services/networkApi.js'
import { compactNumber, fullNumber } from '../utils/leaderboard.js'

// One creator's public profile.
function CreatorProfile() {
  const { handle } = useParams()
  useDocumentTitle(`@${handle}`)
  const { getToken } = useAuth()
  const [state, setState] = useState({ loading: true, creator: null, error: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await fetchCreator(handle, await getToken())
      setState({ loading: false, creator: data.creator, error: '' })
    } catch (failure) {
      setState({ loading: false, creator: null, error: failure.message })
    }
  }, [handle, getToken])

  useEffect(() => { load() }, [load])

  async function run(task, done) {
    setBusy(true)
    setMessage('')
    try {
      await task(await getToken())
      if (done) setMessage(done)
      await load()
    } catch (failure) {
      setMessage(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const creator = state.creator
  return (
    <>
      <PageHeader title={creator ? creator.name : `@${handle}`} eyebrow="Network" description={creator?.bio || undefined} />
      <p className="mb-4 text-sm"><Link to="/network" className="text-muted hover:text-ink hover:underline">← All creators</Link></p>
      {state.error && <Notice tone="warning" className="mb-4">{state.error}</Notice>}

      {creator && (
        <Card className="p-5">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:max-w-md">
            <div><dt className="text-muted">Top video views</dt><dd className="text-lg font-semibold text-ink" title={fullNumber(creator.views)}>{compactNumber(creator.views)}</dd></div>
            <div><dt className="text-muted">Followers</dt><dd className="text-lg font-semibold text-ink">{creator.followers}</dd></div>
          </dl>
          {!creator.isMe && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="sm" variant={creator.following ? 'ghost' : 'primary'} disabled={busy} onClick={() => run((token) => (creator.following ? unfollowCreator(token, creator.handle) : followCreator(token, creator.handle)))}>
                {creator.following ? 'Following' : 'Follow'}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run((token) => reportCreator(token, creator.handle, 'Reported from the profile page'), 'Thanks. We will take a look at this profile.')}>Report</Button>
            </div>
          )}
          {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
        </Card>
      )}
    </>
  )
}

export default CreatorProfile
