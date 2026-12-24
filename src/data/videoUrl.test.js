import { describe, expect, it } from 'vitest'
import { validatePost } from './validators.js'

describe('post YouTube link', () => {
  const base = { title: 'Launch video', caption: 'x', platform: 'YouTube', status: 'Draft', brandId: '' }
  it('is optional and accepts a YouTube video link', () => {
    expect(validatePost({ ...base, videoUrl: '' }).errors.videoUrl).toBeUndefined()
    const ok = validatePost({ ...base, videoUrl: ' https://youtu.be/abcdefghijk ' })
    expect(ok.errors.videoUrl).toBeUndefined()
    expect(ok.values.videoUrl).toBe('https://youtu.be/abcdefghijk')
  })
  it('rejects other links', () => {
    expect(validatePost({ ...base, videoUrl: 'https://example.com/v?v=abcdefghijk' }).errors.videoUrl).toMatch(/YouTube video link/)
  })
})
