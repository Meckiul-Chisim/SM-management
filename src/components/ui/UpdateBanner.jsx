import { useState } from 'react'
import { Download, RefreshCw, X } from 'lucide-react'
import useAppUpdate from '../../hooks/useAppUpdate.js'
import { ANDROID_APK_URL } from '../../config/downloads.js'
import { isNativeApp } from '../../utils/platform.js'
import './update-banner.css'

// "A new version is available" notice.
// Website and installed web app: reload to get the new release.
// Android app: the pages are bundled inside the APK, so the update is a new APK download.
function UpdateBanner() {
  const updateAvailable = useAppUpdate()
  const [dismissed, setDismissed] = useState(false)
  if (!updateAvailable || dismissed) return null

  const native = isNativeApp()

  return (
    <div className="update-banner" role="status">
      <span className="update-banner__text">A new version of TSOMA is available.</span>
      {native ? (
        <a className="update-banner__action" href={ANDROID_APK_URL}>
          <Download size={15} aria-hidden="true" />
          Download update
        </a>
      ) : (
        <button type="button" className="update-banner__action" onClick={() => window.location.reload()}>
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      )}
      <button type="button" className="update-banner__close" aria-label="Dismiss" onClick={() => setDismissed(true)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

export default UpdateBanner
