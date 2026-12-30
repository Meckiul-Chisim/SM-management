import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Modal from '../ui/Modal.jsx'
import Notice from '../ui/Notice.jsx'
import { getMediaFile } from '../../services/mediaStore.js'
import { remoteFileUrl } from '../../services/remoteMedia.js'
import { fetchInstagramStatus } from '../../services/publishApi.js'
import { CAPTION_LIMIT, checkReelFile, postReel } from '../../services/instagram.js'
import { isAuthConfigured } from '../../services/supabase.js'
import { useAuth } from '../../hooks/useAuth.js'

const STAGES = {
  sending: 'Sending the video to Instagram…',
  processing: 'Instagram is processing the video. This can take a minute…',
  publishing: 'Publishing…',
}

// Confirms and runs a real post of the post's video to the person's own Instagram account, as a Reel.
// Nothing starts until the person ticks the confirmation and presses Post.
function InstagramPostModal({ post, onPosted, onClose }) {
  const [confirmed, setConfirmed] = useState(false)
  const [stage, setStage] = useState('idle') // idle | sending | processing | publishing | done
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const controller = useRef(null)
  const { getToken } = useAuth()
  // 'checking' until the server says whether an Instagram account is connected to this login.
  const [connection, setConnection] = useState(isAuthConfigured() ? 'checking' : 'none')
  const busy = ['sending', 'processing', 'publishing'].includes(stage)
  const caption = String(post.caption || '')

  // Closing the window during a post stops waiting for it.
  useEffect(() => () => controller.current?.abort(), [])

  useEffect(() => {
    if (!isAuthConfigured()) return undefined
    let cancelled = false
    getToken()
      .then(fetchInstagramStatus)
      .then((data) => { if (!cancelled) setConnection(data.status) })
      .catch(() => { if (!cancelled) setConnection('none') })
    return () => { cancelled = true }
  }, [getToken])

  async function start() {
    setError('')
    try {
      const file = await getMediaFile(post.media?.id)
      const problem = checkReelFile(file)
      if (problem) { setError(problem); return }
      // Instagram fetches the video itself, so it needs a temporary link to the copy in account storage.
      const videoUrl = await remoteFileUrl(post.media.id, 900)
      if (!videoUrl) { setError('The video is not saved in your account storage yet. Open the post, attach the video again, and try again.'); return }

      controller.current = new AbortController()
      setStage('sending')
      const posted = await postReel({ token: await getToken(), videoUrl, caption, onStage: setStage, signal: controller.current.signal })
      setResult(posted)
      setStage('done')
      onPosted(posted)
    } catch (caught) {
      setStage('idle')
      setError(caught?.name === 'AbortError' ? 'Cancelled. If Instagram already started the post it may still appear on your account.' : caught?.message || 'The post failed.')
    }
  }

  function cancel() {
    if (busy) controller.current?.abort()
    else onClose()
  }

  return (
    <Modal title="Post to Instagram" description={`“${post.title}” will be posted to your own Instagram account.`} onClose={cancel}>
      {stage === 'done' ? (
        <div className="space-y-4">
          <Notice tone="success">Posted. The post is now marked as Published.</Notice>
          {result?.url && (
            <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-brand-700 underline">
              View on Instagram <ExternalLink size={15} aria-hidden="true" />
            </a>
          )}
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : connection === 'checking' ? (
        <p role="status" className="text-sm text-muted">Checking your Instagram connection…</p>
      ) : connection !== 'active' ? (
        <div className="space-y-4">
          <Notice tone="warning">
            {connection === 'needs_reconnect'
              ? <>Instagram no longer allows posting from this account. Connect it again in <Link to="/settings" className="font-semibold underline">Settings</Link>, then come back.</>
              : <>Posting to Instagram is optional and is not switched on yet. Turn it on in <Link to="/settings" className="font-semibold underline">Settings</Link>, then come back.</>}
          </Notice>
          <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Close</Button></div>
        </div>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); start() }} className="space-y-4" noValidate>
          <dl className="grid gap-1 rounded-lg border border-line p-3 text-sm">
            <div className="flex gap-2"><dt className="text-muted">Video</dt><dd className="min-w-0 truncate">{post.media.name}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">Caption</dt><dd className="min-w-0 truncate">{caption || 'No caption'}</dd></div>
          </dl>
          <p className="text-sm leading-6 text-muted">The video is posted as a Reel, and it goes live straight away. Use an MP4 or MOV video.</p>
          {caption.length > CAPTION_LIMIT && <Notice tone="warning">The caption is longer than Instagram’s {CAPTION_LIMIT} characters, so it will be cut off.</Notice>}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={busy} />
            <span>I understand this posts the video publicly to the Instagram account I connected.</span>
          </label>
          {busy && <p role="status" aria-live="polite" className="text-sm text-muted">{STAGES[stage]} Keep this page open.</p>}
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={cancel}>{busy ? 'Stop waiting' : 'Close'}</Button>
            <Button type="submit" disabled={!confirmed || busy}>Post to Instagram</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default InstagramPostModal
