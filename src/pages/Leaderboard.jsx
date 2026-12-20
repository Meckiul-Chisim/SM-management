import { Plus, RefreshCw, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { SelectField, TextField } from '../components/ui/Field.jsx'
import Modal from '../components/ui/Modal.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import PlatformName from '../components/ui/PlatformName.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useToast } from '../hooks/useToast.js'
import { addCreator, fetchCreators, recordNumbers, refreshCreators, removeCreator } from '../services/creatorsApi.js'
import { SORTS, audienceLabel, compactNumber, fullNumber, rankCreators, signedNumber } from '../utils/leaderboard.js'

const PLATFORM_NAMES = { youtube: 'YouTube', instagram: 'Instagram' }
const when = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—')

function Growth({ growth }) {
  if (!growth || growth.audience === null) return <span className="text-muted">Not enough history yet</span>
  const tone = growth.audience > 0 ? 'success' : growth.audience < 0 ? 'danger' : 'neutral'
  return <Badge tone={tone}>{signedNumber(growth.audience)} since {when(growth.since)}</Badge>
}

function Leaderboard() {
  useDocumentTitle('Creator leaderboard')
  const { configured, loading, user, getToken } = useAuth()
  const toast = useToast()
  const [state, setState] = useState({ status: 'idle', error: '', creators: [], youtubeConfigured: true, maxTracked: 25 })
  const [platformFilter, setPlatformFilter] = useState('all')
  const [sort, setSort] = useState('audience')
  const [form, setForm] = useState({ platform: 'youtube', handle: '', followers: '', views: '' })
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState('')
  const [editing, setEditing] = useState(null)
  const [numbers, setNumbers] = useState({ followers: '', views: '' })
  const [removing, setRemoving] = useState(null)

  const userId = user?.id || ''

  const load = useCallback(async () => {
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    try {
      const data = await fetchCreators(await getToken())
      setState({ status: 'ready', error: '', creators: data.creators, youtubeConfigured: data.youtubeConfigured, maxTracked: data.maxTracked })
    } catch (failure) {
      setState((current) => ({ ...current, status: 'error', error: failure.message }))
    }
  }, [getToken])

  useEffect(() => {
    if (userId) load()
  }, [userId, load])

  // Runs one server action, then reloads the list. Errors are shown, never swallowed.
  async function run(label, task, success) {
    setBusy(label)
    try {
      const result = await task(await getToken())
      if (success) toast.show(typeof success === 'function' ? success(result) : success)
      await load()
      return true
    } catch (failure) {
      toast.show(failure.message, 'info')
      return false
    } finally {
      setBusy('')
    }
  }

  async function submitAdd(event) {
    event.preventDefault()
    setFormError('')
    if (!form.handle.trim()) { setFormError('Enter a handle, for example @name.'); return }
    const details = form.platform === 'youtube'
      ? { platform: 'youtube', handle: form.handle }
      : { platform: 'instagram', handle: form.handle, followers: form.followers, views: form.views }
    if (form.platform === 'instagram' && !form.followers.trim()) { setFormError('Enter the follower count you can see on their profile.'); return }
    const added = await run('add', (token) => addCreator(token, details), 'Creator added.')
    if (added) setForm((current) => ({ ...current, handle: '', followers: '', views: '' }))
  }

  async function submitNumbers(event) {
    event.preventDefault()
    const done = await run('record', (token) => recordNumbers(token, editing.id, numbers), 'Numbers updated.')
    if (done) setEditing(null)
  }

  async function confirmRemove() {
    const target = removing
    setRemoving(null)
    await run('remove', (token) => removeCreator(token, target.id), 'Creator removed.')
  }

  const header = <PageHeader title="Creator leaderboard" description="Follow other creators' public numbers and see who is growing." />

  if (!configured) return <>{header}<Notice tone="info">Accounts are not set up on this site, so the leaderboard is not available.</Notice></>
  if (loading) return <>{header}<div role="status" aria-label="Loading leaderboard" className="space-y-3"><div className="skeleton h-24" /><div className="skeleton h-40" /></div></>
  if (!user) {
    return (
      <>{header}
        <Card className="p-6">
          <p className="text-sm text-muted">Sign in to build your own leaderboard of creators.</p>
          <div className="mt-4 flex gap-2"><ButtonLink to="/login?next=/leaderboard">Sign in</ButtonLink><ButtonLink to="/signup?next=/leaderboard" variant="secondary">Create account</ButtonLink></div>
        </Card>
      </>
    )
  }

  const ranked = rankCreators(state.creators, { platform: platformFilter, sort })
  const hasAutomatic = state.creators.some((creator) => creator.source === 'api')
  const full = state.creators.length >= state.maxTracked

  return (
    <>
      <PageHeader
        title="Creator leaderboard"
        description="Follow other creators' public numbers and see who is growing."
        actions={hasAutomatic && <Button variant="secondary" onClick={() => run('refresh', refreshCreators, (r) => (r.refreshed ? `Updated ${r.refreshed} creator${r.refreshed === 1 ? '' : 's'}.` : 'Everything is already up to date.'))} disabled={Boolean(busy)}><RefreshCw size={16} aria-hidden="true" />Refresh numbers</Button>}
      />
      <Notice tone="info" className="mb-5">
        This list is private to you and uses public numbers only. YouTube figures update automatically, at most every 6 hours, and YouTube rounds large counts. Instagram figures are typed in by you and are not verified.
      </Notice>
      {!state.youtubeConfigured && <Notice tone="warning" className="mb-5">YouTube numbers are not switched on for this site yet, so YouTube creators cannot be added. Instagram creators can still be added by hand.</Notice>}
      {state.status === 'error' && <Notice tone="danger" className="mb-5">{state.error}</Notice>}

      <Card className="mb-6 p-5">
        <h2 className="text-base font-semibold text-ink">Add a creator</h2>
        <form onSubmit={submitAdd} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" noValidate>
          <SelectField label="Platform" value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })}>
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram</option>
          </SelectField>
          <TextField label="Handle" placeholder="@name" value={form.handle} onChange={(event) => setForm({ ...form, handle: event.target.value })} autoComplete="off" />
          {form.platform === 'instagram' && (
            <>
              <TextField label="Followers" inputMode="numeric" placeholder="e.g. 12400" value={form.followers} onChange={(event) => setForm({ ...form, followers: event.target.value })} />
              <TextField label="Total views (optional)" inputMode="numeric" value={form.views} onChange={(event) => setForm({ ...form, views: event.target.value })} />
            </>
          )}
          <div className="flex items-end sm:col-span-2 lg:col-span-1">
            <Button type="submit" disabled={Boolean(busy) || full} className="w-full sm:w-auto"><Plus size={16} aria-hidden="true" />Add creator</Button>
          </div>
        </form>
        {formError && <p role="alert" className="mt-3 text-sm font-medium text-danger">{formError}</p>}
        {full && <p className="mt-3 text-sm text-muted">You are tracking the maximum of {state.maxTracked} creators. Remove one to add another.</p>}
      </Card>

      {state.status === 'ready' && state.creators.length === 0 ? (
        <EmptyState icon={Trophy} title="No creators yet" description="Add a creator above to start your leaderboard. Nothing is shown until you add someone." />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:max-w-xl sm:grid-cols-2">
            <SelectField label="Show" value={platformFilter} onChange={(event) => setPlatformFilter(event.target.value)}>
              <option value="all">All platforms</option>
              <option value="youtube">YouTube</option>
              <option value="instagram">Instagram</option>
            </SelectField>
            <SelectField label="Rank by" value={sort} onChange={(event) => setSort(event.target.value)}>
              {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
            </SelectField>
          </div>
          <ol className="stagger space-y-3" aria-label="Leaderboard">
            {ranked.map((creator, index) => (
              <li key={creator.id}>
                <Card as="article" className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-semibold text-ink" aria-label={`Rank ${index + 1}`}>{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold text-ink">{creator.name}</h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                      <span>@{creator.handle}</span>
                      <PlatformName platform={PLATFORM_NAMES[creator.platform]} />
                      {creator.source === 'manual' && <Badge tone="warning">Entered by you · not verified</Badge>}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:text-right">
                    <div>
                      <dt className="text-xs text-muted">{audienceLabel(creator.platform)}</dt>
                      <dd className="font-semibold text-ink" title={fullNumber(creator.audience)}>{creator.audience === null ? 'Hidden' : compactNumber(creator.audience)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Total views</dt>
                      <dd className="font-semibold text-ink" title={fullNumber(creator.views)}>{compactNumber(creator.views)}</dd>
                    </div>
                    <div className="col-span-2 text-xs"><Growth growth={creator.growth} /> <span className="ml-1 text-muted">Checked {when(creator.checkedAt)}</span></div>
                  </dl>
                  <div className="flex gap-2 sm:flex-col">
                    {creator.source === 'manual' && <Button size="sm" variant="secondary" onClick={() => { setEditing(creator); setNumbers({ followers: String(creator.audience ?? ''), views: creator.views === null ? '' : String(creator.views) }) }}>Update numbers</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(creator)} aria-label={`Remove ${creator.name}`}>Remove</Button>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
          {ranked.length === 0 && state.creators.length > 0 && <p className="mt-4 text-sm text-muted">No creators on this platform yet.</p>}
        </>
      )}

      {editing && (
        <Modal title={`Update ${editing.name}`} description="Type the numbers you can see on their profile today." onClose={() => setEditing(null)}>
          <form onSubmit={submitNumbers} className="space-y-4">
            <TextField label="Followers" inputMode="numeric" value={numbers.followers} onChange={(event) => setNumbers({ ...numbers, followers: event.target.value })} data-autofocus />
            <TextField label="Total views (optional)" inputMode="numeric" value={numbers.views} onChange={(event) => setNumbers({ ...numbers, views: event.target.value })} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={busy === 'record'}>Save numbers</Button>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <ConfirmDialog title={`Remove ${removing.name}?`} confirmLabel="Remove" onConfirm={confirmRemove} onCancel={() => setRemoving(null)}>
          Their saved history is removed from your list too. You can add them again later.
        </ConfirmDialog>
      )}
    </>
  )
}

export default Leaderboard
