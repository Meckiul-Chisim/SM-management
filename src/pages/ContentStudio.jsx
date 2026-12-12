import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Columns3, LayoutList, Plus, Search, Sparkles } from 'lucide-react'
import DraftHelper from '../components/content/DraftHelper.jsx'
import BoardCard from '../components/content/BoardCard.jsx'
import PostCard from '../components/content/PostCard.jsx'
import PostFormModal from '../components/content/PostFormModal.jsx'
import YouTubeUploadModal from '../components/content/YouTubeUploadModal.jsx'
import YouTubeThumbnailModal from '../components/content/YouTubeThumbnailModal.jsx'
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
import { copyText } from '../utils/clipboard.js'
import { isValidDateKey, toDateTimeValue } from '../utils/dates.js'
import { ALL, NO_BRAND, filterPosts, sortPosts } from '../utils/filters.js'
import { deleteYouTubeVideo, setYouTubeThumbnail } from '../services/youtube.js'
import { fetchAccessToken } from '../services/connectionsApi.js'
import { useAuth } from '../hooks/useAuth.js'

// Filters live in the address (?search=&brand=&platform=&status=) so a filtered view
// can be bookmarked, and links from other pages (dashboard, brands) land on it.
function ContentStudio() {
  useDocumentTitle('Content studio')
  const { data, addPost, updatePost, deletePost, restorePost, duplicatePost } = useWorkspace()
  const { getToken } = useAuth()
  const toast = useToast()
  const { canAdd, canUse, limitFor } = useBilling()
  const [params, setParams] = useSearchParams()
  // null = closed. { post } edits a post; { initial } starts a new one with some fields filled in.
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deletingYoutube, setDeletingYoutube] = useState(null)
  const [managingThumbnail, setManagingThumbnail] = useState(null)
  const [thumbnailBusy, setThumbnailBusy] = useState(false)
  const [youtubeDeleteBusy, setYoutubeDeleteBusy] = useState(false)
  const [uploading, setUploading] = useState(null) // the post being uploaded to YouTube
  const [copiedId, setCopiedId] = useState('')

  const filters = {
    search: params.get('search') || '',
    brandId: params.get('brand') || ALL,
    platform: params.get('platform') || ALL,
    status: params.get('status') || ALL,
  }
  // ?view=board shows the pipeline board; anything else is the list.
  const view = params.get('view') === 'board' ? 'board' : 'list'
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

  const posts = useMemo(
    () => sortPosts(filterPosts(data.posts, filters, data.brands)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.posts, data.brands, filters.search, filters.brandId, filters.platform, filters.status],
  )

  function save(values) {
    if (dialog.post) {
      updatePost(dialog.post.id, values)
      toast.show('Post saved.')
    } else {
      if (!canAdd('postsPerMonth', countUsage(data).postsPerMonth)) {
        toast.show(`Your plan includes ${limitFor('postsPerMonth')} new posts a month. See Pricing to add more.`, 'info')
        return
      }
      addPost(values)
      toast.show('Post created.')
    }
    setDialog(null)
  }

  function changeStatus(post, status) {
    if (status === 'Planned' && !post.scheduledAt) {
      // A plan needs a date, so ask for one instead of saving a half-valid post.
      setDialog({ post: { ...post, status } })
      toast.show('Choose a date and time to plan this post.', 'info')
      return
    }
    updatePost(post.id, { status })
    toast.show(`Marked as ${status}.`)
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

  async function saveYoutubeThumbnail(file) {
    if (!managingThumbnail?.youtube?.videoId || thumbnailBusy) return
    setThumbnailBusy(true)
    try {
      const { accessToken } = await fetchAccessToken(await getToken(), 'youtube')
      const result = await setYouTubeThumbnail({ accessToken, videoId: managingThumbnail.youtube.videoId, file })
      updatePost(managingThumbnail.id, { youtube: { ...managingThumbnail.youtube, thumbnailUrl: result.thumbnailUrl || managingThumbnail.youtube.thumbnailUrl || '' } })
      toast.show('YouTube thumbnail updated.')
      setManagingThumbnail(null)
    } catch (error) {
      toast.show(error?.message || 'Could not update the YouTube thumbnail.', 'error')
    } finally { setThumbnailBusy(false) }
  }

  async function confirmDeleteYoutube() {
    if (!deletingYoutube?.youtube?.videoId || youtubeDeleteBusy) return
    setYoutubeDeleteBusy(true)
    try {
      const { accessToken } = await fetchAccessToken(await getToken(), 'youtube')
      await deleteYouTubeVideo({ accessToken, videoId: deletingYoutube.youtube.videoId })
      updatePost(deletingYoutube.id, { youtube: null })
      toast.show('Video permanently deleted from YouTube. The workspace post was kept.')
      setDeletingYoutube(null)
    } catch (error) {
      toast.show(error?.message || 'Could not delete the YouTube video.', 'error')
    } finally { setYoutubeDeleteBusy(false) }
  }

  function confirmDelete() {
    const removed = deleting
    deletePost(removed.id)
    // Undo puts the post back exactly as it was.
    toast.show(`“${removed.title}” deleted.`, 'success', { label: 'Undo', onAction: () => { restorePost(removed); toast.show('Post restored.') } })
    setDeleting(null)
  }

  // Called after a real YouTube upload finished: the post becomes Published and keeps the video link.
  function markUploaded(post, { videoId, privacy }) {
    updatePost(post.id, {
      status: 'Published',
      scheduledAt: toDateTimeValue(new Date()),
      youtube: { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, privacy, uploadedAt: new Date().toISOString() },
    })
    toast.show('Uploaded to YouTube.')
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
        description="Create drafts, organise content by brand and platform, and upload finished videos to YouTube."
        actions={<Button onClick={newPost}><Plus size={17} aria-hidden="true" /> New post</Button>}
      />

      <DraftHelper brands={data.brands} onUseDraft={(initial) => setDialog({ initial })} />

      <Notice tone="info" className="mb-5">
        Prepare and track content for any listed platform. YouTube is the only active publishing integration: connect your channel in Settings, then upload a video from its post. For other platforms, copy the content and publish it yourself. Planned dates are reminders—not automatic publishing. The starter draft helper uses templates, not AI.
      </Notice>

      <form role="search" onSubmit={(event) => event.preventDefault()} className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_10rem_10rem]">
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
      </form>

      <div className="mb-4 flex min-h-8 items-center justify-between gap-3 text-sm text-muted" aria-live="polite">
        <p>{posts.length} {posts.length === 1 ? 'post' : 'posts'}{filtersActive ? ` of ${data.posts.length}` : ''}</p>
        <div className="flex items-center gap-2">
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={() => { const next = new URLSearchParams(); if (view === 'board') next.set('view', 'board'); setParams(next, { replace: true }) }}>Clear filters</Button>
          )}
          <div role="group" aria-label="Layout" className="inline-flex rounded-full border border-line bg-surface p-0.5">
            {[['list', 'List', LayoutList], ['board', 'Board', Columns3]].map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors sm:min-h-8 ${view === value ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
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
              <section key={status} aria-labelledby={`col-${status}`} className="min-w-0 rounded-2xl border border-line bg-surface/50 p-3">
                <h2 id={`col-${status}`} className="mb-3 flex items-center justify-between px-1 font-sans text-sm font-semibold tracking-normal text-ink">
                  {status}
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
                brand={data.brands.find((item) => item.id === post.brandId)}
                copied={copiedId === post.id}
                onCopy={() => copy(post)}
                onEdit={() => setDialog({ post })}
                onRepurpose={() => repurpose(post)}
                onDuplicate={() => duplicate(post)}
                onDelete={() => setDeleting(post)}
                onDeleteYoutube={() => setDeletingYoutube(post)}
                onManageThumbnail={() => setManagingThumbnail(post)}
                onStatusChange={(status) => changeStatus(post, status)}
                onUpload={() => (canUse('youtubeUpload') ? setUploading(post) : toast.show('YouTube video uploads are available from the Creator plan. See Pricing to compare plans.', 'info'))}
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
          key={dialog.post?.id || 'new'}
          post={dialog.post && data.posts.some((item) => item.id === dialog.post.id) ? dialog.post : null}
          initial={dialog.post ? undefined : dialog.initial}
          brands={data.brands}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}
      {uploading && (
        <YouTubeUploadModal
          post={uploading}
          onUploaded={(info) => markUploaded(uploading, info)}
          onClose={() => setUploading(null)}
        />
      )}
      {managingThumbnail && (
        <YouTubeThumbnailModal
          post={managingThumbnail}
          busy={thumbnailBusy}
          onSave={saveYoutubeThumbnail}
          onClose={() => { if (!thumbnailBusy) setManagingThumbnail(null) }}
        />
      )}
      {deletingYoutube && (
        <ConfirmDialog
          title="Permanently delete this YouTube video?"
          description="This deletes the actual video from your connected YouTube channel. This cannot be undone. The post and its text will remain in MultiPublish, but its YouTube link will be removed."
          confirmLabel={youtubeDeleteBusy ? 'Deleting…' : 'Permanently delete video'}
          onConfirm={confirmDeleteYoutube}
          onCancel={() => { if (!youtubeDeleteBusy) setDeletingYoutube(null) }}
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
