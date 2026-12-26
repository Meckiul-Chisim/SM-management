import { describe, expect, it } from 'vitest'
import { handleKey, parseHandle, publicHandle, savedYouTubeHandle } from './youtube.js'

describe('parseHandle', () => {
  it.each([
    ['@Nova.Studio', 'Nova.Studio'],
    [' nova.studio ', 'nova.studio'],
    ['https://www.youtube.com/@nova.studio', 'nova.studio'],
    ['youtube.com/@nova_studio/videos', 'nova_studio'],
    ['https://m.youtube.com/@a-b?si=x', 'a-b'],
  ])('reads %s', (input, handle) => expect(parseHandle(input)).toBe(handle))
  it.each(['', 'a', 'two words', 'a@b.com', 'https://evil.example/@nova', '@@x', null, 42])('rejects %s', (input) => expect(parseHandle(input)).toBe(''))
})

describe('handles', () => {
  it('compares handles without @ or case', () => expect(handleKey(' @Nova.Studio ')).toBe('nova.studio'))
  it('keeps only safe public handles', () => {
    expect(publicHandle('@nova.studio')).toBe('nova.studio')
    expect(publicHandle('https://x.com/a')).toBe('')
    expect(publicHandle('a@b.com')).toBe('')
  })
})

describe('savedYouTubeHandle', () => {
  const brands = [
    { accounts: [{ platform: 'Instagram', handle: 'insta' }, { platform: 'YouTube', handle: 'https://www.youtube.com/@nova.studio' }] },
    { accounts: [{ platform: 'YouTube', handle: 'second' }] },
  ]
  it('uses the first YouTube handle saved on any brand', () => expect(savedYouTubeHandle(brands)).toBe('@nova.studio'))
  it('skips unusable handles and copes with nothing saved', () => {
    expect(savedYouTubeHandle([{ accounts: [{ platform: 'YouTube', handle: 'a@b.com' }, { platform: 'YouTube', handle: '@ok_name' }] }])).toBe('@ok_name')
    expect(savedYouTubeHandle([{ accounts: [{ platform: 'Instagram', handle: 'x' }] }])).toBe('')
    expect(savedYouTubeHandle(undefined)).toBe('')
  })
})
