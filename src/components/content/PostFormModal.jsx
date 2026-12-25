import { useState } from 'react'
import { Paperclip, Plus, X } from 'lucide-react'
import Button from '../ui/Button.jsx'
import { SelectField, TextField, TextareaField } from '../ui/Field.jsx'
import Modal from '../ui/Modal.jsx'
import { PLATFORMS, PLATFORM_CAPTION_GUIDE, POST_STATUSES, POST_STATUS_HELP } from '../../data/constants.js'
import { CHECKLIST_LIMITS, INITIAL_CHECK_STEPS, suggestedSteps } from '../../data/postChecklist.js'
import { hasErrors, validatePost } from '../../data/validators.js'
import {
  TAGS_GUIDE,
  YOUTUBE_AUDIENCE,
  YOUTUBE_CATEGORIES,
  YES_NO,
  YES_NO_FIELDS,
  YOUTUBE_COMMENT_SORT,
  YOUTUBE_COMMENTS,
  YOUTUBE_LICENSES,
  YOUTUBE_VISIBILITY,
  parseTags,
  tagsLength,
} from '../../data/postDetails.js'
import { statusNeedsApproval } from '../../utils/approval.js'
import { deleteMediaFile, isCloudMedia, saveMediaFile } from '../../services/mediaStore.js'
import { createId } from '../../utils/id.js'

const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

const BLANK = { title: '', caption: '', brandId: '', platform: 'Instagram', status: 'Draft', scheduledAt: '', videoUrl: '' }

// Create or edit a post. `initial` pre-fills a new post (from the draft helper,
// a repurposed post, or a calendar day). Form state resets each time it opens.
function PostFormModal({ approvalRequired = false, post, initial, brands, snippets = [], knownTags = [], onSave, onClose }) {
  const [form, setForm] = useState(() => {
    const start = { ...BLANK, ...(initial || {}), ...(post || {}) }
    // Tags are edited as one comma-separated line and split again when saving.
    return { ...start, tags: (start.tags || []).join(', '), videoUrl: start.videoUrl ?? '', details: start.details || {} }
  })
  const [errors, setErrors] = useState({})
  const [fileError, setFileError] = useState('')
  const [uploading, setUploading] = useState(false)
  const cloud = isCloudMedia()
  const originalMediaId = post?.media?.id || ''

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const setDetail = (name) => (event) => setForm((current) => ({ ...current, details: { ...current.details, [name]: event.target.value } }))
  const isYouTube = form.platform === 'YouTube'
  const checklist = form.checklist || []
  const setChecklist = (next) => setForm((current) => ({ ...current, checklist: next }))
  const changeStep = (index, changes) => setChecklist(checklist.map((step, i) => (i === index ? { ...step, ...changes } : step)))
  // Adds the suggested steps that are not already in the list (compared ignoring case).
  const addSteps = (steps) => {
    const have = new Set(checklist.map((step) => step.text.trim().toLowerCase()))
    const fresh = steps.filter((text) => !have.has(text.toLowerCase()))
    setChecklist([...checklist, ...fresh.map((text) => ({ text, done: false }))].slice(0, CHECKLIST_LIMITS.items))
  }
  const addSuggested = () => addSteps(suggestedSteps(form.platform))
  // The two checks YouTube runs after upload (copyright and Community Guidelines), done by hand beforehand.
  const addInitialCheckSteps = () => addSteps(INITIAL_CHECK_STEPS)
  const currentTags = parseTags(form.tags)
  const tagCount = tagsLength(currentTags)
  // Tags already used on other posts that are not on this one yet, offered as one-click chips.
  const suggestedTags = knownTags.filter((tag) => !currentTags.some((item) => item.toLowerCase() === tag.toLowerCase())).slice(0, 12)
  const addTag = (tag) => setForm((current) => ({ ...current, tags: [...parseTags(current.tags), tag].join(', ') }))
  // Adds a saved snippet to the end of the post text, on a new line when there is already text.
  const insertSnippet = (event) => {
    const snippet = snippets.find((item) => item.id === event.target.value)
    if (!snippet) return
    setForm((current) => ({ ...current, caption: current.caption.trim() ? `${current.caption.trimEnd()}\n\n${snippet.text}` : snippet.text }))
  }
  const guide = PLATFORM_CAPTION_GUIDE[form.platform]
  const overGuide = guide && form.caption.length > guide

  // The chosen file is stored in this browser straight away. If the form is
  // cancelled, a file that was never saved with the post is removed again.
  async function chooseFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!/^(video|image)\//.test(file.type)) {
      setFileError('Choose a video or an image file.')
      return
    }
    setUploading(true)
    try {
      const id = createId()
      await saveMediaFile(id, file)
      if (form.media && form.media.id !== originalMediaId) deleteMediaFile(form.media.id).catch(() => {})
      setFileError('')
      setForm((current) => ({ ...current, media: { id, name: file.name, type: file.type, size: file.size } }))
    } catch (error) {
      setFileError(error.message || 'This file could not be saved.')
    } finally {
      setUploading(false)
    }
  }

  function removeFile() {
    if (form.media && form.media.id !== originalMediaId) deleteMediaFile(form.media.id).catch(() => {})
    setForm((current) => ({ ...current, media: null }))
  }

  function close() {
    if (form.media && form.media.id !== originalMediaId) deleteMediaFile(form.media.id).catch(() => {})
    onClose()
  }

  function submit(event) {
    event.preventDefault()
    const result = validatePost({ ...form, videoUrl: form.videoUrl, tags: form.tags, details: form.details, checklist: form.checklist })
    setErrors(result.errors)
    if (hasErrors(result.errors)) return
    // A replaced or removed attachment no longer needs its stored file.
    if (originalMediaId && form.media?.id !== originalMediaId) deleteMediaFile(originalMediaId).catch(() => {})
    onSave(result.values)
  }

  return (
    <Modal
      title={post ? 'Edit post' : 'New post'}
      description={cloud ? 'Posts and attached files are saved to your account. TSOMA never posts anything to a social platform.' : 'Posts and attached files are saved in this browser. TSOMA never posts anything to a social platform.'}
      onClose={close}
      wide
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField
          label="Internal title"
          data-autofocus
          value={form.title}
          error={errors.title}
          onChange={set('title')}
          placeholder="e.g. Behind the scenes, launch teaser"
        />
        <TextareaField
          label={isYouTube ? 'Description' : 'Post text'}
          value={form.caption}
          error={errors.caption}
          onChange={set('caption')}
          placeholder="Write the text you want to post…"
          hint={
            <span className={overGuide ? 'font-semibold text-warning' : undefined}>
              {form.caption.length} characters{guide ? ` · ${form.platform} usually allows about ${guide.toLocaleString()}` : ''}
            </span>
          }
        />
        {snippets.length > 0 && (
          <SelectField label="Insert a saved snippet" value="" onChange={insertSnippet}>
            <option value="">Choose a snippet to add to the text…</option>
            {snippets.map((snippet) => <option key={snippet.id} value={snippet.id}>{snippet.name} ({snippet.kind})</option>)}
          </SelectField>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Brand" value={form.brandId} onChange={set('brandId')}>
            <option value="">General workspace</option>
            {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
          </SelectField>
          <SelectField label="Platform" value={form.platform} error={errors.platform} onChange={set('platform')}>
            {PLATFORMS.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
          </SelectField>
          <SelectField label="Status" value={form.status} error={errors.status} onChange={set('status')} hint={POST_STATUS_HELP[form.status]}>
            {POST_STATUSES.map((status) => <option key={status} value={status} disabled={statusNeedsApproval(approvalRequired, { ...post, status: post?.status }, status) && form.status !== status}>{status}</option>)}
          </SelectField>
          <TextField
            label="Planned date and time"
            type="datetime-local"
            value={form.scheduledAt}
            error={errors.scheduledAt}
            onChange={set('scheduledAt')}
            required={form.status === 'Planned'}
            hint="Shown on the calendar. It is a plan only; nothing is posted for you."
          />
          <TextField
            label="YouTube link (optional)"
            inputMode="url"
            placeholder="https://www.youtube.com/watch?v=…"
            value={form.videoUrl}
            error={errors.videoUrl}
            onChange={set('videoUrl')}
            hint="Paste the link of the published video. Its views are read from YouTube and can put you on the public leaderboard, shown with the YouTube handle saved in Brands & profiles. Nothing is typed in by hand."
          />
        </div>
        {isYouTube && (
          <fieldset className="space-y-6 rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-semibold text-ink">YouTube Studio checklist</legend>
            <p className="text-xs leading-5 text-muted">
              The same steps YouTube Studio asks for when you upload, so you can decide everything in advance. The title above is the video title and the description is the video description. Nothing here is sent to YouTube: use "Copy all details" on the post card and paste it in yourself.
            </p>

            <section className="space-y-4" aria-labelledby="yt-step-details">
              <h3 id="yt-step-details" className="text-sm font-semibold text-ink">1 · Details</h3>
              <TextareaField label="Thumbnail plan" value={form.details.thumbnailPlan || ''} onChange={setDetail('thumbnailPlan')} placeholder="Idea, text on the image, colours, face or no face" hint="A note for yourself. Thumbnail images are not stored here; upload yours in YouTube Studio." />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Playlist" value={form.details.playlist || ''} onChange={setDetail('playlist')} placeholder="e.g. Coding journey" />
                <SelectField label="Category" value={form.details.category || ''} onChange={setDetail('category')}>
                  <option value="">Not decided</option>
                  {YOUTUBE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
                <SelectField label="Audience" value={form.details.audience || ''} onChange={setDetail('audience')} hint="YouTube asks this for every video.">
                  <option value="">Not decided</option>
                  {YOUTUBE_AUDIENCE.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
                {YES_NO_FIELDS.filter(([field]) => ['ageRestricted', 'paidPromotion', 'alteredContent', 'allowEmbedding'].includes(field)).map(([field, label]) => (
                  <SelectField key={field} label={label} value={form.details[field] || ''} onChange={setDetail(field)}>
                    <option value="">Not decided</option>
                    {YES_NO.map((item) => <option key={item} value={item}>{item}</option>)}
                  </SelectField>
                ))}
                <TextField label="Video language" value={form.details.language || ''} onChange={setDetail('language')} placeholder="e.g. English" />
                <SelectField label="License" value={form.details.license || ''} onChange={setDetail('license')}>
                  <option value="">Not decided</option>
                  {YOUTUBE_LICENSES.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
                <TextField label="Recording date" type="date" value={form.details.recordingDate || ''} onChange={setDetail('recordingDate')} />
                <TextField label="Location" value={form.details.location || ''} onChange={setDetail('location')} placeholder="e.g. Guwahati, India" />
                <SelectField label="Comments" value={form.details.comments || ''} onChange={setDetail('comments')}>
                  <option value="">Not decided</option>
                  {YOUTUBE_COMMENTS.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
                <SelectField label="Sort comments by" value={form.details.commentSort || ''} onChange={setDetail('commentSort')}>
                  <option value="">Not decided</option>
                  {YOUTUBE_COMMENT_SORT.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
              </div>
              <TextareaField
                label="Chapters"
                value={form.details.chapters || ''}
                onChange={setDetail('chapters')}
                placeholder={'0:00 Intro\n1:30 Setting up the project'}
                hint="YouTube needs the first chapter at 0:00 and at least three chapters."
              />
              <TextareaField label="Pinned comment" value={form.details.pinnedComment || ''} onChange={setDetail('pinnedComment')} placeholder="A comment to pin under the video" />
              <p className="text-xs text-muted">Tags are in the Tags field below the date and time.</p>
            </section>

            <section className="space-y-4" aria-labelledby="yt-step-elements">
              <h3 id="yt-step-elements" className="text-sm font-semibold text-ink">2 · Video elements</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Related video" value={form.details.relatedVideo || ''} onChange={setDetail('relatedVideo')} placeholder="Which of your videos to link to" />
                <TextField label="Subtitles" value={form.details.subtitles || ''} onChange={setDetail('subtitles')} placeholder="e.g. English and Hindi, uploading an .srt" />
              </div>
              <TextareaField label="End screen and cards" value={form.details.endScreen || ''} onChange={setDetail('endScreen')} placeholder="What to show in the last 20 seconds, and which cards to add" />
            </section>

            <section className="space-y-3" aria-labelledby="yt-step-check">
              <h3 id="yt-step-check" className="text-sm font-semibold text-ink">3 · Initial check</h3>
              <p className="text-xs leading-5 text-muted">YouTube checks copyright and Community Guidelines after you upload. Check these yourself first and tick them in "Before you post" below.</p>
              <Button variant="secondary" size="sm" onClick={addInitialCheckSteps}>Add the initial-check steps to my checklist</Button>
            </section>

            <section className="space-y-4" aria-labelledby="yt-step-visibility">
              <h3 id="yt-step-visibility" className="text-sm font-semibold text-ink">4 · Visibility</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField label="Visibility" value={form.details.visibility || ''} onChange={setDetail('visibility')}>
                  <option value="">Not decided</option>
                  {YOUTUBE_VISIBILITY.map((item) => <option key={item} value={item}>{item}</option>)}
                </SelectField>
                {YES_NO_FIELDS.filter(([field]) => ['premiere', 'notifySubscribers'].includes(field)).map(([field, label]) => (
                  <SelectField key={field} label={label} value={form.details[field] || ''} onChange={setDetail(field)}>
                    <option value="">Not decided</option>
                    {YES_NO.map((item) => <option key={item} value={item}>{item}</option>)}
                  </SelectField>
                ))}
              </div>
              <p className="text-xs text-muted">The publish date and time is the planned date above.</p>
            </section>
            {errors.details && <p className="text-xs font-medium text-danger">{errors.details}</p>}
          </fieldset>
        )}
        <div>
          <TextField
            label="Tags (optional)"
            value={form.tags}
            error={errors.tags}
            onChange={set('tags')}
            placeholder="launch, behind the scenes, tutorial"
            hint={isYouTube
              ? <span className={tagCount > TAGS_GUIDE ? 'font-semibold text-warning' : undefined}>Also used as the video tags · {tagCount} of about {TAGS_GUIDE} characters · separate with commas</span>
              : 'Separate tags with commas. Use them to group posts and filter the list.'}
          />
          {suggestedTags.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Your existing tags">
              <span className="text-xs text-muted">Your tags:</span>
              {suggestedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => addTag(tag)}
                  aria-label={`Add tag ${tag}`}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-ink hover:border-brand-700 focus-visible:outline-2 focus-visible:outline-brand-700"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>
        <fieldset className="space-y-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-ink">Before you post</legend>
          <p className="text-xs leading-5 text-muted">Your own checklist for this post. Tick steps here or on the post card.</p>
          {checklist.length > 0 && (
            <ul className="space-y-2">
              {checklist.map((step, index) => (
                <li key={index} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={step.done}
                    onChange={(event) => changeStep(index, { done: event.target.checked })}
                    aria-label={`Done: ${step.text || `step ${index + 1}`}`}
                    className="size-5 shrink-0 accent-brand-700"
                  />
                  <input
                    value={step.text}
                    onChange={(event) => changeStep(index, { text: event.target.value })}
                    aria-label={`Step ${index + 1}`}
                    maxLength={CHECKLIST_LIMITS.text}
                    className="min-w-0 flex-1 rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand-700"
                  />
                  <button
                    type="button"
                    onClick={() => setChecklist(checklist.filter((_, i) => i !== index))}
                    aria-label={`Remove step ${index + 1}`}
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setChecklist([...checklist, { text: '', done: false }])} disabled={checklist.length >= CHECKLIST_LIMITS.items}>
              <Plus size={15} aria-hidden="true" /> Add a step
            </Button>
            <Button variant="ghost" size="sm" onClick={addSuggested} disabled={checklist.length >= CHECKLIST_LIMITS.items}>Add suggested steps</Button>
          </div>
          {errors.checklist && <p className="text-xs font-medium text-danger">{errors.checklist}</p>}
        </fieldset>
        <div>
          <span className="field-label">Video or image (optional)</span>
          {form.media ? (
            <div className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <Paperclip size={16} aria-hidden="true" className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{form.media.name} <span className="text-muted">· {formatSize(form.media.size)}</span></span>
              <button type="button" onClick={removeFile} aria-label="Remove attached file" className="flex size-9 items-center justify-center rounded-md text-muted hover:text-danger"><X size={16} aria-hidden="true" /></button>
            </div>
          ) : (
            <input type="file" accept="video/*,image/*" onChange={chooseFile} disabled={uploading} className="field" aria-label="Attach a video or image" />
          )}
          {fileError
            ? <p className="mt-1.5 text-xs font-medium text-danger">{fileError}</p>
            : <p className="field-help">{uploading ? 'Uploading… keep this window open.' : cloud ? 'Stored privately in your account, up to 50 MB. ' : 'Saved in this browser only. '}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={uploading}>{post ? 'Save changes' : 'Save post'}</Button>
        </div>
      </form>
    </Modal>
  )
}

export default PostFormModal
