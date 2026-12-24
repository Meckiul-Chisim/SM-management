import { describe, expect, it } from 'vitest'
import { handleKey, publicHandle, youtubeVideoId } from './youtube.js'

describe('youtubeVideoId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abcdefghijk', 'abcdefghijk'],
    ['https://youtu.be/abcdefghijk?t=3', 'abcdefghijk'],
    ['https://m.youtube.com/shorts/abc_def-hij', 'abc_def-hij'],
    ['youtube.com/live/abcdefghijk', 'abcdefghijk'],
    ['https://www.youtube.com/embed/abcdefghijk', 'abcdefghijk'],
  ])('reads %s', (url, id) => expect(youtubeVideoId(url)).toBe(id))
  it.each(['', 'nope', 'https://evil.example/watch?v=abcdefghijk', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/@channel', 'https://youtube.com.evil.com/watch?v=abcdefghijk', null])('rejects %s', (url) => expect(youtubeVideoId(url)).toBe(''))
})

describe('handles', () => {
  it('compares handles without @ or case', () => expect(handleKey(' @Nova.Studio ')).toBe('nova.studio'))
  it('keeps only safe public handles', () => {
    expect(publicHandle('@nova.studio')).toBe('nova.studio')
    expect(publicHandle('https://x.com/a')).toBe('')
    expect(publicHandle('a@b.com')).toBe('')
  })
})
