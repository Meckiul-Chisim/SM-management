import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import './pwa-install-prompt.css'

function PWAInstallPrompt() {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) return

    const handleBeforeInstall = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
      setVisible(true)
    }

    const handleInstalled = () => {
      setVisible(false)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  const handleInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice?.outcome === 'accepted') setVisible(false)
    setInstallPrompt(null)
  }

  if (!visible || !installPrompt) return null

  return (
    <aside className="pwa-install-prompt" aria-label="Install MultiPublish">
      <div className="pwa-install-prompt__copy">
        <span className="pwa-install-prompt__eyebrow">DESKTOP & MOBILE APP</span>
        <strong>Install MultiPublish</strong>
        <span>Open your workspace directly from your device.</span>
      </div>
      <button className="pwa-install-prompt__action" type="button" onClick={handleInstall}>
        <Download size={16} aria-hidden="true" />
        Install
      </button>
      <button
        className="pwa-install-prompt__close"
        type="button"
        aria-label="Dismiss install prompt"
        onClick={() => setVisible(false)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  )
}

export default PWAInstallPrompt
