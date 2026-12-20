const CACHE_NAME = 'tsoma-shell-v2'
const APP_SHELL = ['/', '/manifest.webmanifest', '/pwa-icon.svg', '/favicon.svg', '/brand/icon-192.png']
const API_PREFIXES = ['/api/', '/auth/', '/rest/', '/storage/', '/functions/']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME)
        return (await cache.match('/')) || Response.error()
      }),
    )
    return
  }

  const isBuildAsset = url.pathname.startsWith('/assets/')
  const isPublicShellAsset = APP_SHELL.includes(url.pathname)
  if (!isBuildAsset && !isPublicShellAsset) return

  event.respondWith(
    caches.match(request).then(async (cached) => {
      // A build file must never be an HTML page (that is the app shell answering for a missing file).
      const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html')
      if (cached && !isHtml(cached)) return cached
      const response = await fetch(request)
      if (response.ok && response.type === 'basic' && !isHtml(response)) {
        const cache = await caches.open(CACHE_NAME)
        cache.put(request, response.clone())
      }
      return response
    }),
  )
})
