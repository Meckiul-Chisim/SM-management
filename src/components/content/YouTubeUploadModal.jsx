import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import Button from '../ui/Button.jsx'
import { SelectField } from '../ui/Field.jsx'
import Modal from '../ui/Modal.jsx'
import Notice from '../ui/Notice.jsx'
import { getMediaFile, saveMediaFile } from '../../services/mediaStore.js'
import { fetchPublishStatus, fetchUploadToken } from '../../services/publishApi.js'
import { isAuthConfigured } from '../../services/supabase.js'
import { useAuth } from '../../hooks/useAuth.js'
import { PRIVACY_OPTIONS, buildMetadata, checkVideoFile, uploadVideo } from '../../services/youtube.js'

// Confirms and runs a real upload of the post's video to the person's own YouTube channel.
// Nothing starts until the person ticks the confirmation and presses Upload.
function YouTubeUploadModal({ post, onUploaded, onClose }) {
  const [privacy, setPrivacy] = useState('private')
  const [madeForKids, setMadeForKids] = useState('') // '' until chosen: YouTube requires an answer
  const [confirmed, setConfirmed] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | authorizing | uploading | done
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [needsReattach, setNeedsReattach] = useState(false)
  const [restoringFile, setRestoringFile] = useState(false)
  const [recoveredFile, setRecoveredFile] = useState(null)
  const [result, setResult] = useState(null)
  const controller = useRef(null)
  const { getToken } = useAuth()
  // 'checking' until the server says whether a YouTube account is connected to this login.
  const [connection, setConnection] = useState(isAuthConfigured() ? 'checking' : 'none')
  const connected = connection === 'active'
  const busy = phase === 'authorizing' || phase === 'uploading'

  // Closing the dialog during an upload cancels it.
  useEffect(() => () => controller.current?.abort(), [])

  useEffect(() => {
    if (!isAuthConfigured()) return undefined
    let cancelled = false
    getToken()
      .then(fetchPublishStatus)
      .then((data) => { if (!cancelled) setConnection(data.status) })
      .catch(() => { if (!cancelled) setConnection('none') })
    return () => { cancelled = true }
  }, [getToken])

  async function start() {
    setError('')
    if (!madeForKids) { setError('Answer the “made for kids” question. YouTube requires it.'); return }
    try {
      const file = recoveredFile || await getMediaFile(post.media?.id)
      const problem = checkVideoFile(file)
      if (problem) {
        setNeedsReattach(true)
        setError('The attachment details are saved, but the actual video file is missing from this browser and your account storage. Select the original video file again below.')
        return
      }

      controller.current = new AbortController()
      setPhase('authorizing')
      // Every upload gets its short-lived token from the server, which also enforces the daily limits.
      const accessToken = (await fetchUploadToken(await getToken())).accessToken
      setPhase('uploading')
      setProgress(0)
      const uploaded = await uploadVideo({
        accessToken,
        file,
        metadata: buildMetadata({ title: post.title, caption: post.caption, privacy, madeForKids: madeForKids === 'yes' }),
        onProgress: setProgress,
        signal: controller.current.signal,
      })
      setResult(uploaded)
      setPhase('done')
      onUploaded({ videoId: uploaded.videoId, privacy })
    } catch (caught) {
      setPhase('idle')
      setError(caught?.name === 'AbortError' ? 'Upload cancelled.' : caught?.message || 'The upload failed.')
    }
  }

  async function restoreAttachment(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('video/')) {
      setError('Choose the original video file (MP4, MOV or another supported video format).')
      return
    }
    if (!post.media?.id) {
      setError('This post no longer has an attachment record. Edit the post and attach the video again.')
      return
    }
    setRestoringFile(true)
    setError('')
    try {
      // Reuse the post's existing media ID so the attachment remains linked to this post.
      // In account mode this stores the actual bytes in the signed-in user's private bucket.
      await saveMediaFile(post.media.id, file)
      setRecoveredFile(file)
      setNeedsReattach(false)
      setError('Video restored to this post. You can now upload it to YouTube.')
    } catch (caught) {
      setError(caught?.message || 'Could not restore this video to account storage.')
    } finally {
      setRestoringFile(false)
    }
  }

  function cancel() {
    if (busy) controller.current?.abort()
    else onClose()
  }

  return (
    <Modal title="Upload to YouTube" description={`“${post.title}” will be uploaded to your own YouTube channel.`} onClose={cancel}>
      {phase === 'done' ? (
        <div className="space-y-4">
          <Notice tone="success">Uploaded. The post is now marked as Published.</Notice>
          <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-brand-700 underline">
            Watch on YouTube <ExternalLink size={15} aria-hidden="true" />
          </a>
          {privacy === 'private' && <p className="text-sm text-muted">It is private. Open YouTube Studio to change who can watch it.</p>}
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : connection === 'checking' ? (
        <p role="status" className="text-sm text-muted">Checking your YouTube connection…</p>
      ) : !connected ? (
        <div className="space-y-4">
          <Notice tone="warning">
            {connection === 'needs_reconnect'
              ? <>Google no longer allows publishing from this account. Connect it again in <Link to="/settings" className="font-semibold underline">Settings</Link>, then come back to upload.</>
              : <>Publishing to YouTube is optional and is not switched on yet. Turn it on in <Link to="/settings" className="font-semibold underline">Settings</Link>, then come back to upload.</>}
          </Notice>
          <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Close</Button></div>
        </div>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); start() }} className="space-y-4" noValidate>
          <dl className="grid gap-1 rounded-lg border border-line p-3 text-sm">
            <div className="flex gap-2"><dt className="text-muted">Video</dt><dd className="min-w-0 truncate">{post.media.name}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">Title</dt><dd className="min-w-0 truncate">{post.title}</dd></div>
          </dl>
          <SelectField label="Who can watch" value={privacy} onChange={(event) => setPrivacy(event.target.value)} disabled={busy}>
            {PRIVACY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </SelectField>
          <fieldset disabled={busy}>
            <legend className="field-label">Is this video made for kids?</legend>
            {[['no', 'No'], ['yes', 'Yes']].map(([value, label]) => (
              <label key={value} className="mr-5 inline-flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="made-for-kids" value={value} checked={madeForKids === value} onChange={() => setMadeForKids(value)} /> {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={busy} />
            <span>I understand this uploads the video to my YouTube channel using the Google account I connected for publishing.</span>
          </label>
          {phase === 'uploading' && (
            <div role="status" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="h-full bg-brand-700 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <p className="mt-1.5 text-xs text-muted">Uploading… {Math.round(progress * 100)}%. Keep this page open.</p>
            </div>
          )}
          {phase === 'authorizing' && <p role="status" className="text-sm text-muted">Preparing secure YouTube authorization…</p>}
          {needsReattach && (
            <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
              <p className="text-sm font-semibold text-ink">Restore the missing video</p>
              <p className="text-xs text-muted">Choose the original video from your computer. It will be saved privately to this post's account storage; it will not be published until you press Upload to YouTube.</p>
              <input
                type="file"
                accept="video/*"
                aria-label="Choose the original video file"
                onChange={restoreAttachment}
                disabled={restoringFile || busy}
                className="field"
              />
              {restoringFile && <p role="status" className="text-xs text-muted">Saving video to your account…</p>}
            </div>
          )}
          {error && <Notice tone={needsReattach ? 'warning' : recoveredFile ? 'success' : 'danger'}>{error}</Notice>}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={cancel}>{busy ? 'Cancel upload' : 'Close'}</Button>
            <Button type="submit" disabled={!confirmed || busy}>Upload to YouTube</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default YouTubeUploadModal
