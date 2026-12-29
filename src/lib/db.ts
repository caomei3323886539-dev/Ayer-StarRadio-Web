import { clear, createStore, del, get, keys, set } from 'idb-keyval'
import type { Track } from './catalog'
import { AUDIO_CACHE, cacheSize } from './offline'
import { getCoverCacheStats } from './coverCache'

/**
 * IndexedDB 统一数据管理：
 * 1) ayer-catalog-cache：持久化线上曲库快照、同步时间与优选线路（启动 0ms 秒开）
 * 2) ayer-local-music：持久化用户导入的本机音乐本体与统计
 */
const catalogStore = createStore('ayer-catalog-cache', 'snapshots')
const localStore = createStore('ayer-local-music', 'files')

export interface CatalogSnapshot {
  tracks: Track[]
  syncedAt: number
  sourceBase: string
}

export interface StorageOverview {
  quotaBytes: number
  usageBytes: number
  audioCacheBytes: number
  audioCacheCount: number
  coverCacheBytes: number
  coverCacheCount: number
  catalogCount: number
  catalogSyncedAt: number | null
  catalogSource: string | null
  localTrackCount: number
  localTrackBytes: number
  localStorageBytes: number
}

const SNAPSHOT_KEY = 'latest'

export async function saveCatalogSnapshot(tracks: Track[], sourceBase: string): Promise<CatalogSnapshot> {
  // 剥离 Vue 响应式 Proxy，避免 IndexedDB 结构化克隆抛 DataCloneError
  const plainTracks: Track[] = JSON.parse(JSON.stringify(tracks))
  const snap: CatalogSnapshot = { tracks: plainTracks, syncedAt: Date.now(), sourceBase }
  try {
    await set(SNAPSHOT_KEY, snap, catalogStore)
  } catch { /* 忽略 IDB 不可用环境 */ }
  return snap
}

export async function loadCatalogSnapshot(): Promise<CatalogSnapshot | null> {
  try {
    const snap = await get<CatalogSnapshot>(SNAPSHOT_KEY, catalogStore)
    if (snap && Array.isArray(snap.tracks) && snap.tracks.length) return snap
  } catch { /* 忽略 */ }
  return null
}

export async function clearCatalogSnapshot() {
  try {
    await del(SNAPSHOT_KEY, catalogStore)
  } catch { /* 忽略 */ }
}

export async function getLocalMusicStats(): Promise<{ count: number; bytes: number }> {
  try {
    const ks = await keys(localStore)
    let bytes = 0
    for (const k of ks) {
      const rec = await get<{ file?: Blob; cover?: Blob }>(k, localStore)
      bytes += (rec?.file?.size ?? 0) + (rec?.cover?.size ?? 0)
    }
    return { count: ks.length, bytes }
  } catch {
    return { count: 0, bytes: 0 }
  }
}

export async function clearLocalMusicStore() {
  try {
    await clear(localStore)
  } catch { /* 忽略 */ }
}

function estimateLocalStorageBytes(): number {
  try {
    let total = 0
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k) continue
      const v = localStorage.getItem(k) || ''
      total += (k.length + v.length) * 2
    }
    return total
  } catch {
    return 0
  }
}

/** 汇总所有存储层（Cache Storage + IndexedDB + localStorage + 浏览器配额） */
export async function inspectStorageOverview(): Promise<StorageOverview> {
  let quotaBytes = 0
  let usageBytes = 0
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate()
      quotaBytes = est.quota ?? 0
      usageBytes = est.usage ?? 0
    } catch { /* 忽略 */ }
  }

  let audioCacheCount = 0
  if (typeof caches !== 'undefined') {
    try {
      const c = await caches.open(AUDIO_CACHE)
      audioCacheCount = (await c.keys()).length
    } catch { /* 忽略 */ }
  }

  const [audioCacheBytes, coverStats, snap, localStats] = await Promise.all([
    cacheSize().catch(() => 0),
    getCoverCacheStats().catch(() => ({ count: 0, bytes: 0 })),
    loadCatalogSnapshot(),
    getLocalMusicStats(),
  ])

  return {
    quotaBytes,
    usageBytes,
    audioCacheBytes,
    audioCacheCount,
    coverCacheBytes: coverStats.bytes,
    coverCacheCount: coverStats.count,
    catalogCount: snap?.tracks.length ?? 0,
    catalogSyncedAt: snap?.syncedAt ?? null,
    catalogSource: snap?.sourceBase ?? null,
    localTrackCount: localStats.count,
    localTrackBytes: localStats.bytes,
    localStorageBytes: estimateLocalStorageBytes(),
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}
