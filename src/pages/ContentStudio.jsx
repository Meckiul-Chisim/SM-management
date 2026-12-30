import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Columns3, LayoutList, Plus, Search, Sparkles } from 'lucide-react'
import DraftHelper from '../components/content/DraftHelper.jsx'
import IdeaBank from '../components/content/IdeaBank.jsx'
import SnippetLibrary from '../components/content/SnippetLibrary.jsx'
import BoardCard from '../components/content/BoardCard.jsx'
import PostCard from '../components/content/PostCard.jsx'
import PostFormModal from '../components/content/PostFormModal.jsx'
import InstagramPostModal from '../components/content/InstagramPostModal.jsx'
import YouTubeUploadModal from '../components/content/YouTubeUploadModal.jsx'
import Button from '../components/ui/Button.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { SelectField } from '../components/ui/Field.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { PLATFORMS, POST_STATUSES } from '../data/constants.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useBilling } from '../hooks/useBilling.js'
import { countUsage } from '../utils/usage.js'
import { useToast } from '../hooks/useToast.js'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { useAuth } from '../hooks/useAuth.js'
import { useTeams } from '../hooks/useTeams.js'
import Modal from '../components/ui/Modal.jsx'
import { TextareaField } from '../components/ui/Field.jsx'
import { APPROVER_ROLES, NOTE_MAX, approvalState, editsContent, nextApproval, statusNeedsApproval } from '../utils/approval.js'
import { copyText } from '../utils/clipboard.js'
import { formatDetails } from '../data/postDetails.js'
import { isValidDateKey } from '../utils/dates.js'
import { ALL, NO_BRAND, collectTags, filterPosts, sortPosts } from '../utils/filters.js'

// Filters live in the address (?search=&brand=&platform=&status=) so a filtered view
// can be bookmarked, and links from other pages (dashboard, brands) land on it.
function ContentStudio() {
  useDocumentTitle('Content studio')
  const { data, addPost, updatePost, deletePost, restorePost, duplicatePost, addIdea, deleteIdea, restoreIdea, addSnippet, deleteSnippet, restoreSnippet } = useWorkspace()
  const toast = useToast()
  const { user } = useAuth()
  const { activeTeam } = useTeams()
  // Approval only exists inside a team workspace.
  const teamRole = activeTeam?.role || ''
  const approvalRequired = Boolean(activeTeam?.requireApproval)
  const [deciding, setDeciding] = useState(null) // a post waiting for a "request changes" note
  const [note, setNote] = useState('')
  const { canAdd, limitFor } = useBilling()
  const [params, setParams] = useSearchParams()
  // null = closed. { post } edits a post; { initial } starts a new one with some fields filled in.
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [instagramPosting, setInstagramPosting] = useState(null) // the post being published to Instagram
  const [uploading, setUploading] = useState(null) // the post whose video is being uploaded to YouTube
  const [copiedId, setCopiedId] = useState('')
  const [copiedDetailsId, setCopiedDetailsId] = useState('')

  const filters = {
    search: params.get('search') || '',
    brandId: params.get('brand') || ALL,
    platform: params.get('platform') || ALL,
    status: params.get('status') || ALL,
    tag: params.get('tag') || ALL,
    approval: params.get('approval') || ALL,
  }
  // ?view=board shows the pipeline board; anything else is the list.
  const view = params.get('view') === 'board' ? 'board' : 'list'
  const allTags = useMemo(() => collectTags(data.posts), [data.posts])
  const filtersActive = Object.entries(filters).some(([key, value]) => value !== (key === 'search' ? '' : ALL))

  function setFilter(name, value) {
    const next = new URLSearchParams(params)
    if (!value || value === ALL) next.delete(name)
    else next.set(name, value)
    setParams(next, { replace: true })
  }

  // One-off instructions from other pages: ?new=1[&date=YYYY-MM-DD] and ?post=<id>.
  // They open the dialog once and are then removed from the address.
  useEffect(() => {
    const wantsNew = params.get('new') === '1'
    const postId = params.get('post')
    if (!wantsNew && !postId) return
    if (wantsNew) {
      const date = params.get('date')
      setDialog({ initial: isValidDateKey(date) ? { status: 'Planned', scheduledAt: `${date}T09:00` } : {} })
    } else {
      const post = data.posts.find((item) => item.id === postId)
      if (post) setDialog({ post })
      else toast.show('That post no longer exists.', 'info')
    }
    const next = new URLSearchParams(params)
    ;['new', 'date', 'post'].forEach((key) => next.delete(key))
    setParams(next, { replace: true })
  }, [params, setParams, data.posts, toast])

  const waiting = useMemo(() => data.posts.filter((post) => approvalState(post) === 'pending').length, [data.posts])
  const posts = useMemo(
    () => sortPosts(filterPosts(data.posts, filters, data.brands)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.posts, data.brands, filters.search, filters.brandId, filters.platform, filters.status, filters.tag, filters.approval],
  )

  function save(values) {
    if (dialog.post) {
      // Changing the words of an approved post cancels its approval.
      const cancelApproval = teamRole && approvalState(dialog.post) === 'approved' && editsContent(dialog.post, values)
      updatePost(dialog.post.id, cancelApproval ? { ...values, approval: undefined } : values)
      toast.show(cancelApproval ? 'Post saved. Its approval was cancelled because the text changed.' : 'Post saved.')
    } else {
      if (!canAdd('postsPerMonth', countUsage(data).postsPerMonth)) {
        toast.show(`Your plan includes ${limitFor('postsPerMonth')} new posts a month. See Pricing to add more.`, 'info')
        return
      }
      addPost(values)
      // A post written from an idea replaces that idea in the bank.
      if (dialog.ideaId) deleteIdea(dialog.ideaId)
      toast.show('Post created.')
    }
    setDialog(null)
  }

  // Submit, withdraw, approve, request changes or reopen. The database refuses an approval from
  // anyone who is not an approver or the owner, so these buttons are a convenience, not the lock.
  function runApproval(post, action) {
    if (action === 'requestChanges') { setNote(''); setDeciding(post); return }
    updatePost(post.id, { approval: nextApproval(action, { by: user?.email || '' }) })
    toast.show({ submit: 'Submitted for approval.', withdraw: 'Withdrawn.', approve: 'Approved.', reopen: 'Reopened for edits.' }[action])
  }

  function changeStatus(post, status) {
    if (statusNeedsApproval(approvalRequired, post, status)) {
      toast.show('This team needs the post approved before it is Ready or Planned.', 'info')
      return
    }
    if (status === 'Planned' && !post.scheduledAt) {
      // A plan needs a date, so ask for one instead of saving a half-valid post.
      setDialog({ post: { ...post, status } })
      toast.show('Choose a date and time to plan this post.', 'info')
      return
    }
    updatePost(post.id, { status })
    toast.show(`Marked as ${status}.`)
  }

  // Called after YouTube accepted the video: the post is now published, with a link to the video.
  function markUploaded(post, { videoId, privacy }) {
    updatePost(post.id, {
      status: 'Published',
      scheduledAt: new Date().toISOString(),
      youtube: { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, privacy, uploadedAt: new Date().toISOString() },
    })
  }

  // Called after Instagram accepted the Reel: the post is now published, with a link to it.
  function markPostedToInstagram(post, { mediaId, url }) {
    updatePost(post.id, { status: 'Published', scheduledAt: new Date().toISOString(), instagram: { mediaId, url, postedAt: new Date().toISOString() } })
  }

  // Why a post cannot be uploaded yet, or '' when it can. A team that requires approval keeps its rule.
  function uploadBlockedReason(post) {
    if (teamRole === 'viewer') return 'Viewers cannot upload.'
    if (approvalRequired && approvalState(post) !== 'approved') return 'This team needs the post approved before it is uploaded.'
    return ''
  }

  function repurpose(post) {
    const next = PLATFORMS[(PLATFORMS.indexOf(post.platform) + 1) % PLATFORMS.length]
    setDialog({
      initial: {
        title: `${post.title} (${next})`,
        caption: post.caption,
        brandId: post.brandId,
        platform: next,
        status: 'Draft',
      },
    })
  }

  async function copy(post) {
    const ok = await copyText(post.caption || post.title)
    if (ok) {
      setCopiedId(post.id)
      window.setTimeout(() => setCopiedId((current) => (current === post.id ? '' : current)), 1800)
    } else {
      toast.show('Copy is not available here. Open the post and copy the text manually.', 'error')
    }
  }

  // Ticks or unticks one checklist step straight from the card.
  function toggleStep(post, index) {
    updatePost(post.id, { checklist: post.checklist.map((step, i) => (i === index ? { ...step, done: !step.done } : step)) })
  }

  // Title, description and every YouTube detail as one block of text to paste into YouTube Studio.
  async function copyDetails(post) {
    const ok = await copyText(formatDetails(post))
    if (ok) {
      setCopiedDetailsId(post.id)
      window.setTimeout(() => setCopiedDetailsId((current) => (current === post.id ? '' : current)), 1800)
    } else {
      toast.show('Copy is not available here. Open the post and copy the details manually.', 'error')
    }
  }

  function confirmDelete() {
    const removed = deleting
    deletePost(removed.id)
    // Undo puts the post back exactly as it was.
    toast.show(`“${removed.title}” deleted.`, 'success', { label: 'Undo', onAction: () => { restorePost(removed); toast.show('Post restored.') } })
    setDeleting(null)
  }

  function duplicate(post) {
    duplicatePost(post)
    toast.show('Duplicated as a new draft.')
  }

  function setView(next) {
    const copy = new URLSearchParams(params)
    if (next === 'board') copy.set('view', 'board')
    else copy.delete('view')
    setParams(copy, { replace: true })
  }

  const newPost = () => setDialog({ initial: {} })

  return (
    <div className="haven-route haven-route--content">
      <PageHeader
        title="Content studio"
        description="Create, organise and prepare content for the platforms you publish to yourself."
        actions={<Button onClick={newPost}><Plus size={17} aria-hidden="true" /> New post</Button>}
      />

      <IdeaBank
        ideas={data.ideas}
        brands={data.brands}
        onAdd={addIdea}
        onDelete={deleteIdea}
        onRestore={restoreIdea}
        onWrite={(idea) => setDialog({
          ideaId: idea.id,
          initial: { title: idea.title, caption: idea.notes, brandId: idea.brandId, ...(idea.platform ? { platform: idea.platform } : {}), status: 'Draft' },
        })}
      />

      <SnippetLibrary snippets={data.snippets} onAdd={addSnippet} onDelete={deleteSnippet} onRestore={restoreSnippet} />

      <DraftHelper brands={data.brands} onUseDraft={(initial) => setDialog({ initial })} />

      <Notice tone="info" className="mb-5">
        Prepare content here, then copy it to the social platform yourself. The exceptions are YouTube and Instagram: if you choose to turn them on in Settings, you can upload a post's video to your own YouTube channel or post it to your own Instagram account. Planned dates are reminders only. The starter draft helper uses templates, not AI.
      </Notice>

      {APPROVER_ROLES.includes(teamRole) && filters.approval === ALL && waiting > 0 && (
        <Notice tone="warning" className="mb-5">
          <span className="flex flex-wrap items-center gap-3">
            {waiting} {waiting === 1 ? 'post is' : 'posts are'} waiting for your approval.
            <Button variant="secondary" size="sm" onClick={() => setFilter('approval', 'pending')}>Show them</Button>
          </span>
        </Notice>
      )}

      <form role="search" onSubmit={(event) => event.preventDefault()} className={`mb-4 grid gap-3 sm:grid-cols-2 ${allTags.length ? 'lg:grid-cols-[1fr_11rem_10rem_10rem_10rem]' : 'lg:grid-cols-[1fr_11rem_10rem_10rem]'}`}>
        <label className="relative block sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Search posts</span>
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            type="search"
            className="field !pl-10"
            value={filters.search}
            onChange={(event) => setFilter('search', event.target.value)}
            placeholder="Search title, text or brand"
          />
        </label>
        <SelectField label="Brand" className="[&>label]:sr-only" value={filters.brandId} onChange={(event) => setFilter('brand', event.target.value)}>
          <option value={ALL}>All brands</option>
          <option value={NO_BRAND}>General workspace</option>
          {data.brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
        </SelectField>
        <SelectField label="Platform" className="[&>label]:sr-only" value={filters.platform} onChange={(event) => setFilter('platform', event.target.value)}>
          <option value={ALL}>All platforms</option>
          {PLATFORMS.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
        </SelectField>
        <SelectField label="Status" className="[&>label]:sr-only" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
          <option value={ALL}>All statuses</option>
          {POST_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
        </SelectField>
        {(allTags.length > 0 || filters.tag !== ALL) && (
          <SelectField label="Tag" className="[&>label]:sr-only" value={filters.tag} onChange={(event) => setFilter('tag', event.target.value)}>
            <option value={ALL}>All tags</option>
            {allTags.map((tag) => <option key={tag} value={tag}>#{tag}</option>)}
            {filters.tag !== ALL && !allTags.some((tag) => tag.toLowerCase() === filters.tag.toLowerCase()) && <option value={filters.tag}>#{filters.tag}</option>}
          </SelectField>
        )}
      </form>

      <div className="mb-4 flex min-h-8 items-center justify-between gap-3 text-sm text-muted" aria-live="polite">
        <p>{posts.length} {posts.length === 1 ? 'post' : 'posts'}{filtersActive ? ` of ${data.posts.length}` : ''}</p>
        <div className="flex items-center gap-2">
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={() => { const next = new URLSearchParams(); if (view === 'board') next.set('view', 'board'); setParams(next, { replace: true }) }}>Clear filters</Button>
          )}
          <div role="group" aria-label="Layout" className="mp-tabs">
            {[['list', 'List', LayoutList], ['board', 'Board', Columns3]].map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className="mp-tab"
              >
                <Icon size={14} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {posts.length && view === 'board' ? (
        <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {POST_STATUSES.map((status) => {
            const column = posts.filter((post) => post.status === status)
            return (
              <section key={status} aria-labelledby={`col-${status}`} data-status={status} className="mp-column min-w-0 p-3">
                <h2 id={`col-${status}`} className="mb-3 flex items-center justify-between px-1 font-sans text-sm font-semibold tracking-normal text-ink">
                  <span className="inline-flex items-center gap-2"><i className="mp-column__dot" aria-hidden="true" />{status}</span>
                  <span className="rounded-full bg-panel px-2 py-0.5 text-xs font-medium text-muted">{column.length}</span>
                </h2>
                {column.length ? (
                  <ul className="space-y-3">
                    {column.map((post) => (
                      <li key={post.id}>
                        <BoardCard
                          post={post}
                          brand={data.brands.find((item) => item.id === post.brandId)}
                          onEdit={() => setDialog({ post })}
                          onStatusChange={(next) => changeStatus(post, next)}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-1 py-6 text-center text-xs text-muted">Nothing here</p>
                )}
              </section>
            )
          })}
        </div>
      ) : posts.length ? (
        <ul className="stagger grid gap-4 lg:grid-cols-2">
          {posts.map((post) => (
            <li key={post.id} className="min-w-0">
              <PostCard
                post={post}
                approvalRequired={approvalRequired}
                userId={user?.id || ''}
                brand={data.brands.find((item) => item.id === post.brandId)}
                copied={copiedId === post.id}
                copiedDetails={copiedDetailsId === post.id}
                onCopy={() => copy(post)}
                onCopyDetails={() => copyDetails(post)}
                onToggleStep={(index) => toggleStep(post, index)}
                onTagClick={(tag) => setFilter('tag', tag)}
                onEdit={() => setDialog({ post })}
                onRepurpose={() => repurpose(post)}
                onDuplicate={() => duplicate(post)}
                onDelete={() => setDeleting(post)}
                onStatusChange={(status) => changeStatus(post, status)}
                onUpload={() => setUploading(post)}
                onInstagram={() => setInstagramPosting(post)}
                uploadBlockedReason={uploadBlockedReason(post)}
                teamRole={teamRole}
                onApproval={(action) => runApproval(post, action)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Sparkles}
          title={data.posts.length ? 'No posts match these filters' : 'Start with your first post'}
          description={data.posts.length
            ? 'Try a different search, or clear the filters.'
            : 'Write some text, choose a brand and platform, then save it as a draft or plan it on the calendar.'}
          action={data.posts.length
            ? <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>
            : <Button onClick={newPost}><Plus size={17} aria-hidden="true" /> Create a post</Button>}
        />
      )}

      {dialog && (
        <PostFormModal
          approvalRequired={approvalRequired}
          key={dialog.post?.id || 'new'}
          post={dialog.post && data.posts.some((item) => item.id === dialog.post.id) ? dialog.post : null}
          initial={dialog.post ? undefined : dialog.initial}
          brands={data.brands}
          snippets={data.snippets}
          knownTags={allTags}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}
      {deciding && (
        <Modal title="Request changes" description={`Tell the editor what to change in “${deciding.title}”.`} onClose={() => setDeciding(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              updatePost(deciding.id, { approval: nextApproval('requestChanges', { by: user?.email || '', note }) })
              setDeciding(null)
              toast.show('Changes requested.')
            }}
            className="space-y-4"
          >
            <TextareaField label="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} maxLength={NOTE_MAX} rows={3} data-autofocus />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setDeciding(null)}>Cancel</Button>
              <Button type="submit">Request changes</Button>
            </div>
          </form>
        </Modal>
      )}
      {instagramPosting && (
        <InstagramPostModal
          post={instagramPosting}
          onPosted={(result) => markPostedToInstagram(instagramPosting, result)}
          onClose={() => setInstagramPosting(null)}
        />
      )}
      {uploading && (
        <YouTubeUploadModal
          post={uploading}
          onUploaded={(result) => markUploaded(uploading, result)}
          onClose={() => setUploading(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete “${deleting.title}”?`}
          description="This removes the post from this browser. You can undo it straight after."
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

export default ContentStudio
