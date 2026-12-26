// Minimal safe app-shell service worker for PengiVibes PWA.
// Never caches /api/* or WebSocket traffic or external origins.
const CACHE_NAME = 'pengivibes-shell-v1'
const SHELL_ASSETS = ['./', './index.html', './favicon.svg', './manifest.webmanifest']

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_ASSETS).catch(() => undefined)),
  )
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))),
    ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.includes('/api/') || url.pathname.endsWith('/ws')) return

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone()
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => undefined)
        }
        return res
      })
      .catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))),
  )
})
