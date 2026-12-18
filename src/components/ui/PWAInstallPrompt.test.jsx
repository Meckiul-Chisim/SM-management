import { describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import PWAInstallPrompt from './PWAInstallPrompt.jsx'
import { ANDROID_APK_URL } from '../../config/downloads.js'

describe('install dialog', () => {
  it('offers a mobile download and a desktop install', async () => {
    window.matchMedia = window.matchMedia || ((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
    render(<PWAInstallPrompt />)
    act(() => { window.dispatchEvent(new Event('multipublish:open-install')) })

    const dialog = await screen.findByRole('dialog', { name: 'Get MultiPublish' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mobile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Desktop' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download for android/i })).toHaveAttribute('href', ANDROID_APK_URL)
  })
})
