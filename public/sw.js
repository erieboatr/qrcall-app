/*
 * QRcall service worker. Deliberately tiny.
 *
 * It does ONE thing: if a page cannot be loaded because the phone has no
 * connection, show /offline.html instead of the browser's error page.
 *
 * It never stores pages, API answers, Supabase data or anything else, so the
 * board and service calls are always live from the network.
 *
 * To turn the app's offline page off: delete this file and components/pwa-register.tsx.
 */
const CACHE = 'qrcall-offline-v1'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  // Only page navigations, only GET. Everything else (API, images, Supabase) is left alone.
  if (request.mode !== 'navigate' || request.method !== 'GET') return
  event.respondWith(
    fetch(request).catch(() => caches.match(OFFLINE_URL).then((cached) => cached || Response.error())),
  )
})
