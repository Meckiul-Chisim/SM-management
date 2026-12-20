import { afterEach, describe, expect, it, vi } from 'vitest'
import { call } from './apiCall.js'
import { SITE_URL } from '../config/downloads.js'

describe('api calls', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete window.Capacitor
  })

  const stub = () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('uses the same site on the web', async () => {
    const fetchMock = stub()
    await call('/api/subscription', 't')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/subscription')
  })

  it('goes to the live site from inside the Android app', async () => {
    window.Capacitor = { isNativePlatform: () => true }
    const fetchMock = stub()
    await call('/api/subscription', 't')
    expect(fetchMock.mock.calls[0][0]).toBe(`${SITE_URL}/api/subscription`)
  })
})
