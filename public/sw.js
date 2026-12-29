// 离线应用外壳缓存（命名与清理范围须与 src/lib/swCachePolicy.ts 严格一致）
// 离线音频（ayer-offline-audio-v1）与封面缓存（ayer-cover-cache-v1）由应用层独立管理，严禁误删
const SHELL_CACHE = 'ayer-web-shell-v6'
const SHELL_CACHE_PREFIX = 'ayer-web-shell-'
const LEGACY_SHELL_CACHES = ['ayer-web-v1']
const PROTECTED_AUDIO_CACHE_PREFIX = 'ayer-offline-audio-'
const PROTECTED_COVER_CACHE_PREFIX = 'ayer-cover-cache-'
const CORE_URLS = ['./', './index.html', './icon.svg', './manifest.webmanifest']

function shouldDeleteCache(key) {
  if (!key || key === SHELL_CACHE) return false
  if (key.startsWith(PROTECTED_AUDIO_CACHE_PREFIX)) return false
  if (key.startsWith(PROTECTED_COVER_CACHE_PREFIX)) return false
  return key.startsWith(SHELL_CACHE_PREFIX) || LEGACY_SHELL_CACHES.includes(key)
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(CORE_URLS).catch(() => {})))
})

// 由前端更新提示按钮发送 SKIP_WAITING 后按需激活新版本，避免听歌中途突兀中断
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter(shouldDeleteCache).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // 音频流、实时曲库目录与封面由应用层多线路与专用缓存接管
  if (/\.(mp3|flac|m4a|ogg|wav|aac|opus)$/i.test(url.pathname) || url.pathname.endsWith('tracks.json')) return

  const scopePath = new URL(self.registration.scope).pathname
  const inAppScope = url.origin === self.location.origin && url.pathname.startsWith(scopePath)
  const isCover = /\/covers\//.test(url.pathname)
  if (!inAppScope && !isCover) return

  if (req.mode === 'navigate' && inAppScope) {
    e.respondWith(
      caches.open(SHELL_CACHE).then((cache) =>
        fetch(req)
          .then((res) => {
            if (res.ok) cache.put('./index.html', res.clone())
            return res
          })
          .catch(async () => (await cache.match(req)) || (await cache.match('./index.html'))),
      ),
    )
    return
  }

  e.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(req)
      const usableCached = cached && !(req.mode === 'cors' && cached.type === 'opaque') ? cached : undefined
      const networkFetch = fetch(req)
        .then((res) => {
          if (res.ok || (res.type === 'opaque' && !usableCached)) cache.put(req, res.clone())
          return res
        })
        .catch(() => usableCached)
      return usableCached || networkFetch
    }),
  )
})
