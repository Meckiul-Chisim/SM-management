// Posting a video to Instagram as a Reel. The server holds the saved login; this module only runs
// the three steps in order and waits while Instagram processes the video.
//
//   1. hand Instagram a temporary link to the video      (createInstagramReel)
//   2. check every few seconds until it has processed it (instagramReelStatus)
//   3. publish it                                        (finishInstagramReel)

import { createInstagramReel, finishInstagramReel, instagramReelStatus } from './publishApi.js'

export const CAPTION_LIMIT = 2200
export const POLL_MS = 3000
export const GIVE_UP_AFTER_MS = 5 * 60 * 1000

// Returns an error message if this file cannot become a Reel, otherwise ''.
export function checkReelFile(file) {
  if (!file) return 'Attach a video file to this post first.'
  if (!['video/mp4', 'video/quicktime'].includes(String(file.type || ''))) return 'Instagram Reels need an MP4 or MOV video. Attach one to this post.'
  if (file.size === 0) return 'This video file is empty.'
  return ''
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')) }, { once: true })
})

// Resolves with { mediaId, url }. Rejects with an Error whose message is safe to show.
// `onStage` is told 'sending', 'processing' and 'publishing' so the window can say what is happening.
export async function postReel({ token, videoUrl, caption, onStage = () => {}, signal, api = {}, wait = sleep, pollMs = POLL_MS, giveUpAfterMs = GIVE_UP_AFTER_MS }) {
  const steps = { create: createInstagramReel, status: instagramReelStatus, finish: finishInstagramReel, ...api }
  onStage('sending')
  const { containerId } = await steps.create(token, { videoUrl, caption: String(caption || '').slice(0, CAPTION_LIMIT) })

  onStage('processing')
  const started = Date.now()
  for (;;) {
    await wait(pollMs, signal)
    const { state, detail } = await steps.status(token, containerId)
    if (state === 'FINISHED') break
    if (state === 'ERROR' || state === 'EXPIRED') throw new Error(detail ? `Instagram could not process this video: ${detail}` : 'Instagram could not process this video. Use an MP4 (H.264) video and try again.')
    if (Date.now() - started > giveUpAfterMs) throw new Error('Instagram is taking too long to process this video. Try again in a few minutes.')
  }

  onStage('publishing')
  return steps.finish(token, containerId)
}
