import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PWAInstallPrompt from './PWAInstallPrompt.jsx'
import { ANDROID_APK_URL } from '../../config/downloads.js'

describe('install dialog', () => {
  it('offers a mobile download and a desktop install', async () => {
    window.matchMedia = window.matchMedia || ((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
    render(<PWAInstallPrompt />)
    act(() => { window.dispatchEvent(new Event('multipublish:open-install')) })

    const dialog = await screen.findByRole('dialog', { name: 'Get TSOMA' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mobile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Desktop' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download for android/i })).toHaveAttribute('href', ANDROID_APK_URL)
  })

  describe('mobile banner', () => {
    const setUserAgent = (value) => vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(value)

    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    it('shows on an Android browser and opens the download dialog', async () => {
      setUserAgent('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile')
      render(<PWAInstallPrompt />)
      fireEvent.click(await screen.findByRole('button', { name: 'Download' }))
      expect(await screen.findByRole('link', { name: /download for android/i })).toHaveAttribute('href', ANDROID_APK_URL)
    })

    it('stays hidden once dismissed', async () => {
      setUserAgent('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile')
      const { unmount } = render(<PWAInstallPrompt />)
      fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }))
      unmount()
      render(<PWAInstallPrompt />)
      expect(screen.queryByRole('region', { name: /get the tsoma app/i })).not.toBeInTheDocument()
    })

    it('does not show on desktop browsers', () => {
      setUserAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/120')
      render(<PWAInstallPrompt />)
      expect(screen.queryByRole('region', { name: /get the tsoma app/i })).not.toBeInTheDocument()
    })
  })
})
