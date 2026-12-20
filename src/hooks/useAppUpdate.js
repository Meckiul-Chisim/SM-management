import { useEffect, useState } from 'react'
import { APP_BUILD_ID } from '../config/build.js'
import { SITE_URL } from '../config/downloads.js'
import { isNativeApp } from '../utils/platform.js'

const CHECK_EVERY_MS = 10 * 60 * 1000

/**
 * Tells the app when the live site has a newer release than the one running.
 * Checks shortly after start, whenever the app comes back to the foreground, and every
 * ten minutes. Network errors are ignored: no banner is better than a wrong banner.
 */
export default function useAppUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false)

  useEffect(() => {
    if (APP_BUILD_ID === 'dev') return undefined
    const base = isNativeApp() ? SITE_URL : ''
    let cancelled = false

    const check = async () => {
      try {
        const response = await fetch(`${base}/version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!response.ok) return
        const { build } = await response.json()
        if (!cancelled && typeof build === 'string' && build !== APP_BUILD_ID) setUpdateAvailable(true)
      } catch {
        // Offline or blocked: try again next time.
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }

    const first = window.setTimeout(check, 4000)
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return updateAvailable
}
