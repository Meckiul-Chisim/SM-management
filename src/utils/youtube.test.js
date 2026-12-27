import { describe, expect, it } from 'vitest'
import { publicHandle } from './youtube.js'

describe('publicHandle', () => {
  it('keeps only safe public handles, without the @', () => {
    expect(publicHandle('@nova.studio')).toBe('nova.studio')
    expect(publicHandle(' Nova_Studio ')).toBe('Nova_Studio')
    expect(publicHandle('https://x.com/a')).toBe('')
    expect(publicHandle('a@b.com')).toBe('')
    expect(publicHandle('x')).toBe('')
    expect(publicHandle(null)).toBe('')
  })
})
