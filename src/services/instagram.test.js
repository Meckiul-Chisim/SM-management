import { describe, expect, it, vi } from 'vitest'
import { checkReelFile, postReel } from './instagram.js'

const noWait = async () => {}

describe('checkReelFile', () => {
  it('accepts MP4 and MOV and explains every refusal', () => {
    expect(checkReelFile({ type: 'video/mp4', size: 10 })).toBe('')
    expect(checkReelFile({ type: 'video/quicktime', size: 10 })).toBe('')
    expect(checkReelFile(null)).toMatch(/Attach a video/)
    expect(checkReelFile({ type: 'video/webm', size: 10 })).toMatch(/MP4 or MOV/)
    expect(checkReelFile({ type: 'video/mp4', size: 0 })).toMatch(/empty/)
  })
})

describe('postReel', () => {
  const make = (states) => {
    const queue = [...states]
    return {
      create: vi.fn(async () => ({ containerId: '900001' })),
      status: vi.fn(async () => queue.shift()),
      finish: vi.fn(async () => ({ mediaId: '1', url: 'https://www.instagram.com/reel/x/' })),
    }
  }
  it('sends, waits until Instagram has processed the video, then publishes', async () => {
    const api = make([{ state: 'IN_PROGRESS' }, { state: 'IN_PROGRESS' }, { state: 'FINISHED' }])
    const stages = []
    const result = await postReel({ token: 't', videoUrl: 'https://v', caption: 'hi', onStage: (s) => stages.push(s), api, wait: noWait })
    expect(result.url).toContain('instagram.com')
    expect(stages).toEqual(['sending', 'processing', 'publishing'])
    expect(api.status).toHaveBeenCalledTimes(3)
    expect(api.finish).toHaveBeenCalledWith('t', '900001')
  })
  it('cuts the caption to Instagram\'s limit', async () => {
    const api = make([{ state: 'FINISHED' }])
    await postReel({ token: 't', videoUrl: 'v', caption: 'x'.repeat(3000), api, wait: noWait })
    expect(api.create.mock.calls[0][1].caption).toHaveLength(2200)
  })
  it('stops with Instagram\'s reason when processing fails, and never publishes', async () => {
    const api = make([{ state: 'ERROR', detail: 'Video codec not supported' }])
    await expect(postReel({ token: 't', videoUrl: 'v', api, wait: noWait })).rejects.toThrow(/codec not supported/)
    expect(api.finish).not.toHaveBeenCalled()
  })
  it('gives up after the time limit', async () => {
    const api = { create: async () => ({ containerId: '1' }), status: async () => ({ state: 'IN_PROGRESS' }), finish: vi.fn() }
    await expect(postReel({ token: 't', videoUrl: 'v', api, wait: noWait, giveUpAfterMs: -1 })).rejects.toThrow(/taking too long/)
    expect(api.finish).not.toHaveBeenCalled()
  })
})
