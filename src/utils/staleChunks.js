// After a new release, a tab (or cached copy) opened earlier asks for page files that no
// longer exist. Instead of an error screen, reload once to pick up the new version.

const KEY = 'tsoma-chunk-reload'
const RETRY_AFTER_MS = 30 * 1000

// True when an error is a page file that failed to load (rather than a bug in the page).
export const isChunkLoadError = (error) =>
  /dynamically imported module|importing a module script failed|failed to load module script|unable to preload/i.test(
    String(error?.message || error || ''),
  )

export function installStaleChunkRecovery(target = window) {
  const onPreloadError = (event) => {
    try {
      const last = Number(target.sessionStorage.getItem(KEY))
      // Already reloaded a moment ago: stop here so a real outage cannot cause a reload loop.
      if (last && Date.now() - last < RETRY_AFTER_MS) return
      target.sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      return // No storage, so a loop could not be prevented: show the error screen instead.
    }
    event.preventDefault()
    target.location.reload()
  }
  target.addEventListener('vite:preloadError', onPreloadError)
  return () => target.removeEventListener('vite:preloadError', onPreloadError)
}
