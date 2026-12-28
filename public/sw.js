// 离线应用外壳 + 封面缓存（离线音频由 src/lib/offline.ts 的 ayer-offline-audio-v1 单独管理）
const SHELL_CACHE = 'ayer-web-shell-v3'
const CORE_URLS = ['./', './index.html', './icon.svg', './manifest.webmanifest']

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(CORE_URLS).catch(() => {})))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('ayer-web') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // 音频流与实时曲库目录交给应用层管理
  if (/\.(mp3|flac|m4a|ogg|wav|aac|opus)$/i.test(url.pathname) || url.pathname.endsWith('tracks.json')) return

  const isSameOrigin = url.origin === location.origin
  const isCover = /\/covers\//.test(url.pathname)
  if (!isSameOrigin && !isCover) return

  e.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(req)
      const usableCached = cached && !(req.mode === 'cors' && cached.type === 'opaque') ? cached : undefined
      const networkFetch = fetch(req)
        .then((res) => {
          if (res.ok || (res.type === 'opaque' && !usableCached)) cache.put(req, res.clone())
          return res
        })
        .catch(() => usableCached || (req.mode === 'navigate' ? cache.match('./index.html') : undefined))
      return usableCached || networkFetch
    }),
  )
})
