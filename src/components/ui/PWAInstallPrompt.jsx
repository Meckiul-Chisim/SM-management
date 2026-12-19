import { useEffect, useState } from 'react'
import { Download, Monitor, Smartphone, X } from 'lucide-react'
import { ANDROID_APK_URL } from '../../config/downloads.js'
import { isInstalledApp, isMobileBrowser } from '../../utils/platform.js'
import './pwa-install-prompt.css'

// The mobile banner stays hidden for a week after it is dismissed.
const BANNER_KEY = 'tsoma-app-banner-dismissed'
const BANNER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

function bannerSnoozed() {
  try {
    const at = Number(window.localStorage.getItem(BANNER_KEY))
    return Boolean(at) && Date.now() - at < BANNER_SNOOZE_MS
  } catch {
    return false
  }
}

function PWAInstallPrompt() {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [installed, setInstalled] = useState(isInstalledApp)
  const [bannerVisible, setBannerVisible] = useState(() => isMobileBrowser() && !bannerSnoozed())

  useEffect(() => {
    const handleBeforeInstall = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }

    const handleOpenInstall = () => {
      if (!installed) setModalOpen(true)
    }

    const handleInstalled = () => {
      setInstalled(true)
      setModalOpen(false)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    window.addEventListener('multipublish:open-install', handleOpenInstall)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
      window.removeEventListener('multipublish:open-install', handleOpenInstall)
    }
  }, [installed])

  useEffect(() => {
    if (!modalOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalOpen])

  const handleInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice?.outcome === 'accepted') {
      setInstalled(true)
      setModalOpen(false)
    }
    setInstallPrompt(null)
  }

  const dismissBanner = () => {
    setBannerVisible(false)
    try {
      window.localStorage.setItem(BANNER_KEY, String(Date.now()))
    } catch {
      // Private mode: the banner simply comes back next visit.
    }
  }

  const banner =
    bannerVisible && !installed && !modalOpen ? (
      <div className="pwa-banner" role="region" aria-label="Get the TSOMA app">
        <Smartphone size={18} aria-hidden="true" />
        <span className="pwa-banner__text">Get the TSOMA app</span>
        <button
          type="button"
          className="pwa-banner__action"
          onClick={() => {
            setModalOpen(true)
            dismissBanner()
          }}
        >
          Download
        </button>
        <button type="button" className="pwa-banner__close" aria-label="Dismiss" onClick={dismissBanner}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    ) : null

  if (!modalOpen || installed) return banner

  return (
    <div
      className="pwa-install-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setModalOpen(false)
      }}
    >
      <section
        className="pwa-install-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        aria-describedby="pwa-install-description"
      >
        <button
          className="pwa-install-modal__close"
          type="button"
          aria-label="Close install dialog"
          onClick={() => setModalOpen(false)}
        >
          <X size={17} aria-hidden="true" />
        </button>
        <span className="pwa-install-modal__eyebrow">TSOMA FOR YOUR DEVICE</span>
        <h2 id="pwa-install-title">Get TSOMA</h2>
        <p id="pwa-install-description">Choose the version that fits the device you are on.</p>

        <div className="pwa-install-options">
          <section className="pwa-install-option" aria-labelledby="pwa-option-mobile">
            <Smartphone size={20} aria-hidden="true" />
            <h3 id="pwa-option-mobile">Mobile</h3>
            <a className="pwa-install-modal__action" href={ANDROID_APK_URL} download="TSOMA.apk">
              <Download size={16} aria-hidden="true" />
              Download for Android
            </a>
            <p>Open the downloaded file and allow the install when Android asks.</p>
            <p>
              iPhone or iPad: open this site in Safari, tap Share, then “Add to Home Screen”.
            </p>
          </section>

          <section className="pwa-install-option" aria-labelledby="pwa-option-desktop">
            <Monitor size={20} aria-hidden="true" />
            <h3 id="pwa-option-desktop">Desktop</h3>
            {installPrompt ? (
              <button className="pwa-install-modal__action" type="button" onClick={handleInstall}>
                <Download size={16} aria-hidden="true" />
                Install desktop app
              </button>
            ) : (
              <p>In Chrome or Edge, use “Install app” in the address bar or the browser menu.</p>
            )}
            <p>Opens in its own window, with no browser tabs.</p>
          </section>
        </div>
      </section>
    </div>
  )
}

export default PWAInstallPrompt
