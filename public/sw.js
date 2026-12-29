// 离线应用外壳 + 封面缓存（命名与清理范围须与 src/lib/swCachePolicy.ts 严格一致）
// 离线音频缓存在 ayer-offline-audio-v1 中独立管理，激活清理时严禁误删用户离线音频或同源其他站点缓存
const SHELL_CACHE = 'ayer-web-shell-v4'
const SHELL_CACHE_PREFIX = 'ayer-web-shell-'
const LEGACY_SHELL_CACHES = ['ayer-web-v1']
const PROTECTED_AUDIO_CACHE_PREFIX = 'ayer-offline-audio-'
const CORE_URLS = ['./', './index.html', './icon.svg', './manifest.webmanifest']

function shouldDeleteCache(key) {
  if (!key || key === SHELL_CACHE) return false
  if (key.startsWith(PROTECTED_AUDIO_CACHE_PREFIX)) return false
  return key.startsWith(SHELL_CACHE_PREFIX) || LEGACY_SHELL_CACHES.includes(key)
}

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(CORE_URLS).catch(() => {})))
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
  // 音频流与实时曲库目录交给应用层管理
  if (/\.(mp3|flac|m4a|ogg|wav|aac|opus)$/i.test(url.pathname) || url.pathname.endsWith('tracks.json')) return

  const scopePath = new URL(self.registration.scope).pathname
  const inAppScope = url.origin === self.location.origin && url.pathname.startsWith(scopePath)
  const isCover = /\/covers\//.test(url.pathname)
  if (!inAppScope && !isCover) return

  // 页面导航采用网络优先、离线回退缓存外壳，确保线上发版即时生效且离线可启动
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
