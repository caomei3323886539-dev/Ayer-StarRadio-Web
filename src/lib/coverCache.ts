import { candidateAssetUrls } from './catalog'
import { reportCdnFailure, reportCdnSuccess } from './cdnHealth'

/** 独立封面缓存（Cache Storage + 内存 LRU ObjectURL） */
export const COVER_CACHE = 'ayer-cover-cache-v1'
const MAX_MEM = 64

const memMap = new Map<string, string>()

function remember(key: string, objUrl: string) {
  if (memMap.has(key)) {
    memMap.delete(key)
  } else if (memMap.size >= MAX_MEM) {
    const oldestKey = memMap.keys().next().value
    if (oldestKey) {
      const oldUrl = memMap.get(oldestKey)
      memMap.delete(oldestKey)
      if (oldUrl) URL.revokeObjectURL(oldUrl)
    }
  }
  memMap.set(key, objUrl)
}

function baseOf(url: string): string {
  try {
    const u = new URL(url)
    const idx = u.pathname.indexOf('/covers/')
    return idx >= 0 ? u.origin + u.pathname.slice(0, idx + 1) : u.origin + '/'
  } catch {
    return url
  }
}

/**
 * 加载封面并自动缓存到 Cache Storage；若主源失败则按多线路候选自动故障转移。
 * 对 blob:/data: 本地封面直接原样返回。
 */
export async function resolveCachedCover(url: string | null): Promise<string | null> {
  if (!url) return null
  if (/^(blob:|data:)/.test(url)) return url

  const memHit = memMap.get(url)
  if (memHit) {
    remember(url, memHit)
    return memHit
  }

  // 1. 优先命中 Cache Storage
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(COVER_CACHE)
      const hit = await cache.match(url)
      if (hit && hit.type !== 'opaque') {
        const objUrl = URL.createObjectURL(await hit.blob())
        remember(url, objUrl)
        return objUrl
      }
    } catch { /* 忽略 */ }
  }

  // 2. 按健康排序的多线路候选逐一尝试拉取并写入封面缓存
  const candidates = candidateAssetUrls(url)
  for (const cand of candidates) {
    const t0 = performance.now()
    const base = baseOf(cand)
    try {
      const res = await fetch(cand, { mode: 'cors' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      reportCdnSuccess(base, performance.now() - t0)
      if (typeof caches !== 'undefined') {
        caches
          .open(COVER_CACHE)
          .then((c) => c.put(url, new Response(blob, { headers: { 'content-type': blob.type || 'image/webp', 'content-length': String(blob.size) } })))
          .catch(() => {})
      }
      const objUrl = URL.createObjectURL(blob)
      remember(url, objUrl)
      return objUrl
    } catch {
      reportCdnFailure(base)
    }
  }
  return null
}

export async function getCoverCacheStats(): Promise<{ count: number; bytes: number }> {
  if (typeof caches === 'undefined') return { count: 0, bytes: 0 }
  try {
    const cache = await caches.open(COVER_CACHE)
    const reqs = await cache.keys()
    let bytes = 0
    for (const r of reqs) {
      const res = await cache.match(r)
      bytes += Number(res?.headers.get('content-length')) || 0
    }
    return { count: reqs.length, bytes }
  } catch {
    return { count: 0, bytes: 0 }
  }
}

export async function clearCoverCache() {
  for (const u of memMap.values()) URL.revokeObjectURL(u)
  memMap.clear()
  if (typeof caches !== 'undefined') {
    await caches.delete(COVER_CACHE)
  }
}
