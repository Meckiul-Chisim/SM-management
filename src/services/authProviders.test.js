import { describe, expect, it } from 'vitest'
import { enabledProviders } from './authProviders.js'

describe('enabledProviders', () => {
  it('shows nothing unless providers are listed', () => {
    expect(enabledProviders('')).toEqual([])
    expect(enabledProviders(undefined)).toEqual([])
  })

  it('keeps known providers once each, ignoring spaces, case and unknown names', () => {
    expect(enabledProviders(' Google, github,google ,myspace')).toEqual(['google', 'github'])
  })
})
