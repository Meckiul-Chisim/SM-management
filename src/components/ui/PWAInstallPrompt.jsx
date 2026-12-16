import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import './pwa-install-prompt.css'

function PWAInstallPrompt() {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [installed, setInstalled] = useState(
    window.matchMedia('(display-mode: standalone)').matches || Boolean(window.navigator.standalone),
  )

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

  if (!modalOpen || installed) return null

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
        <div className="pwa-install-modal__icon" aria-hidden="true">
          <Download size={22} />
        </div>
        <span className="pwa-install-modal__eyebrow">MULTIPUBLISH FOR YOUR DEVICE</span>
        <h2 id="pwa-install-title">Install Creators Space</h2>
        <p id="pwa-install-description">
          Add Creators Space to your device for quick access in its own app window.
        </p>
        {installPrompt ? (
          <button className="pwa-install-modal__action" type="button" onClick={handleInstall}>
            <Download size={16} aria-hidden="true" />
            Install app
          </button>
        ) : (
          <p className="pwa-install-modal__help">
            { /iPhone|iPad|iPod/i.test(window.navigator.userAgent)
              ? 'In Safari, tap Share, then choose “Add to Home Screen”.'
              : 'If your browser supports installation, use its Install app option in the address bar or browser menu.'}
          </p>
        )}
      </section>
    </div>
  )
}

export default PWAInstallPrompt
