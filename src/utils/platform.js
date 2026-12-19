// Small helpers for telling how the app is being run. Kept in one place so the header,
// the install dialog and the mobile banner always agree.

/** True inside the Android app (Capacitor wrapper). */
export function isNativeApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.())
}

/** True when running as an installed PWA or inside the native app. */
export function isInstalledApp() {
  return (
    isNativeApp() ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean(window.navigator.standalone)
  )
}

/** True for phones and tablets running Android or iOS in a normal browser tab. */
export function isMobileBrowser() {
  return /android|iphone|ipad|ipod/i.test(window.navigator.userAgent || '') && !isInstalledApp()
}
