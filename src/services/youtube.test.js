import { describe, expect, it, vi } from 'vitest'
import { setYouTubeThumbnail } from './youtube.js'

describe('setYouTubeThumbnail', () => {
  it('uploads a JPG thumbnail with the video ID and returns YouTube image URL', async () => {
    const file = new Blob(['image-bytes'], { type: 'image/jpeg' })
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ high: { url: 'https://i.ytimg.com/vi/video123/hqdefault.jpg' } }] }),
    })

    const result = await setYouTubeThumbnail({ accessToken: 'token', videoId: 'video123', file, fetchImpl })

    expect(fetchImpl).toHaveBeenCalledWith(
      'https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=video123',
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer token', 'Content-Type': 'image/jpeg' },
        body: file,
      }),
    )
    expect(result.thumbnailUrl).toBe('https://i.ytimg.com/vi/video123/hqdefault.jpg')
  })

  it('rejects unsupported image formats before making a request', async () => {
    const fetchImpl = vi.fn()
    const file = new Blob(['image-bytes'], { type: 'image/webp' })

    await expect(setYouTubeThumbnail({ accessToken: 'token', videoId: 'video123', file, fetchImpl }))
      .rejects.toThrow('Choose a JPG or PNG image')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects oversized images before making a request', async () => {
    const fetchImpl = vi.fn()
    const file = { type: 'image/png', size: 50 * 1024 * 1024 + 1 }

    await expect(setYouTubeThumbnail({ accessToken: 'token', videoId: 'video123', file, fetchImpl }))
      .rejects.toThrow('50 MB or smaller')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('shows a useful message when YouTube refuses the thumbnail', async () => {
    const file = new Blob(['image-bytes'], { type: 'image/png' })
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: { errors: [{ reason: 'forbidden' }] } }),
    })

    await expect(setYouTubeThumbnail({ accessToken: 'token', videoId: 'video123', file, fetchImpl }))
      .rejects.toThrow('YouTube could not set this thumbnail')
  })
})
