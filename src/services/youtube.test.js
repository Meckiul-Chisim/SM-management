import { describe, expect, it, vi } from 'vitest'
import { buildMetadata, checkVideoFile, explainFailure, sendFile, startUpload, uploadVideo } from './youtube.js'

const video = (over = {}) => ({ name: 'clip.mp4', type: 'video/mp4', size: 1000, ...over })

describe('buildMetadata', () => {
  it('defaults to private, strips angle brackets and limits the lengths', () => {
    const meta = buildMetadata({ title: `<b>${'x'.repeat(200)}</b>`, caption: 'hi <script>', madeForKids: false })
    expect(meta.status).toEqual({ privacyStatus: 'private', selfDeclaredMadeForKids: false })
    expect(meta.snippet.title).toHaveLength(100)
    expect(meta.snippet.title).not.toMatch(/[<>]/)
    expect(meta.snippet.description).toBe('hi script')
  })
  it('never guesses the made-for-kids answer or an unknown privacy value', () => {
    const meta = buildMetadata({ title: '', privacy: 'everyone', madeForKids: 'yes' })
    expect(meta.status).toEqual({ privacyStatus: 'private', selfDeclaredMadeForKids: false })
    expect(meta.snippet.title).toBe('Untitled video')
  })
})

describe('checkVideoFile', () => {
  it('accepts a video and explains every refusal', () => {
    expect(checkVideoFile(video())).toBe('')
    expect(checkVideoFile(null)).toMatch(/Attach a video/)
    expect(checkVideoFile(video({ type: 'image/png' }))).toMatch(/needs a video/)
    expect(checkVideoFile(video({ size: 0 }))).toMatch(/empty/)
  })
})

describe('explainFailure', () => {
  it('turns Google errors into plain language', () => {
    expect(explainFailure(401)).toMatch(/expired/)
    expect(explainFailure(403, { error: { errors: [{ reason: 'quotaExceeded' }] } })).toMatch(/limit/)
    expect(explainFailure(403)).toMatch(/Connect YouTube for publishing again/)
    expect(explainFailure(503)).toMatch(/temporary/)
  })
})

describe('upload', () => {
  it('asks for an upload address with the token, then sends the file and returns the video link', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200, headers: { Location: 'https://upload.example/session' } }))
    class FakeXHR {
      upload = {}
      open(method, url) { this.method = method; this.url = url }
      setRequestHeader() {}
      send() { this.upload.onprogress?.({ lengthComputable: true, loaded: 500, total: 1000 }); this.status = 200; this.responseText = JSON.stringify({ id: 'abc12345' }); this.onload() }
    }
    const progress = []
    const result = await uploadVideo({ accessToken: 'tok', file: video(), metadata: buildMetadata({ title: 'T' }), onProgress: (p) => progress.push(p), fetchImpl, XHR: FakeXHR })
    expect(result).toEqual({ videoId: 'abc12345', url: 'https://www.youtube.com/watch?v=abc12345' })
    expect(progress).toEqual([0.5])
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer tok')
  })
  it('refuses a bad file before any request', async () => {
    const fetchImpl = vi.fn()
    await expect(uploadVideo({ accessToken: 't', file: video({ type: 'text/plain' }), metadata: {}, fetchImpl })).rejects.toThrow(/video file/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
  it('shows a readable error when YouTube refuses to start or the connection drops', async () => {
    const refused = async () => new Response(JSON.stringify({ error: { errors: [{ reason: 'youtubeSignupRequired' }] } }), { status: 403 })
    await expect(startUpload({ accessToken: 't', file: video(), metadata: {}, fetchImpl: refused })).rejects.toThrow(/no YouTube channel/)
    class DroppedXHR { upload = {}; open() {} setRequestHeader() {} send() { this.onerror() } }
    await expect(sendFile({ uploadUrl: 'u', file: video(), XHR: DroppedXHR })).rejects.toThrow(/connection dropped/)
  })
})
