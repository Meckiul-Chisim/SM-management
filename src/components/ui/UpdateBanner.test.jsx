import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import UpdateBanner from './UpdateBanner.jsx'
import { ANDROID_APK_URL } from '../../config/downloads.js'

vi.mock('../../config/build.js', () => ({ APP_BUILD_ID: 'build-1' }))

function serveVersion(build) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build }) }))
}

async function runFirstCheck() {
  await act(async () => { await vi.advanceTimersByTimeAsync(4500) })
}

describe('update banner', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete window.Capacitor
  })

  it('stays hidden when the site is on the same build', async () => {
    serveVersion('build-1')
    render(<UpdateBanner />)
    await runFirstCheck()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers a refresh on the web when a newer build is live', async () => {
    serveVersion('build-2')
    render(<UpdateBanner />)
    await runFirstCheck()
    expect(screen.getByRole('status')).toHaveTextContent(/new version of tsoma/i)
    expect(screen.getByRole('button', { name: /refresh/i })).toBeInTheDocument()
  })

  it('offers the APK download inside the Android app', async () => {
    window.Capacitor = { isNativePlatform: () => true }
    serveVersion('build-2')
    render(<UpdateBanner />)
    await runFirstCheck()
    expect(screen.getByRole('link', { name: /download update/i })).toHaveAttribute('href', ANDROID_APK_URL)
  })

  it('ignores a failed check', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<UpdateBanner />)
    await runFirstCheck()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
