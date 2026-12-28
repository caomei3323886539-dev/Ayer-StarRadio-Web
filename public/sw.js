// 简易离线外壳：应用资源 stale-while-revalidate，封面图缓存优先；音频与曲库不缓存（走网络）
const CACHE = 'ayer-web-v1'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (/\.(mp3|flac|m4a|ogg|wav)$/i.test(url.pathname) || url.pathname.endsWith('tracks.json')) return
  const isCover = /\/covers\//.test(url.pathname)
  if (url.origin !== location.origin && !isCover) return
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req)
    const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r }).catch(() => hit)
    return hit || net
  }))
})
