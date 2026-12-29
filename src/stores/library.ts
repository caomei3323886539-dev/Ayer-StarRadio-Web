import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { getActiveAssetBase, loadCatalog, type Track } from '../lib/catalog'
import * as off from '../lib/offline'
import * as db from '../lib/db'
import { safeUuid } from '../lib/compat'
import { applyBackupPlan, validateBackupJson, type BackupConflictStrategy, type BackupStats, type ParsedBackup } from '../lib/backup'
import { toast } from '../ui'

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
  createdAt: number
}

const KEY = 'ayer-starradio-web:library'

function emptyStats(): BackupStats {
  return { playCounts: {}, listenSeconds: 0, lastPlayedAt: {}, dailySeconds: {} }
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const useLibrary = defineStore('library', () => {
  const saved = load()
  const tracks = ref<Track[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const favorites = ref<string[]>(saved.favorites ?? [])
  const playlists = ref<Playlist[]>(saved.playlists ?? [])
  const recents = ref<string[]>(saved.recents ?? [])
  const knownIds = ref<string[] | null>(saved.knownIds ?? null)
  const searchHistory = ref<string[]>(Array.isArray(saved.searchHistory) ? saved.searchHistory : [])
  const stats = ref<BackupStats>({
    ...emptyStats(),
    ...(saved.stats && typeof saved.stats === 'object' ? saved.stats : {}),
  })
  const newIds = ref<string[]>([])

  watch(
    [favorites, playlists, recents, knownIds, searchHistory, stats],
    () => {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          favorites: favorites.value,
          playlists: playlists.value,
          recents: recents.value,
          knownIds: knownIds.value,
          searchHistory: searchHistory.value,
          stats: stats.value,
        }),
      )
    },
    { deep: true },
  )

  const localTracks = ref<Track[]>([])
  const offlineIds = ref<string[]>([])
  const progress = ref<Record<string, number>>({})
  const allTracks = computed(() => [...tracks.value, ...localTracks.value])
  const byId = computed(() => new Map(allTracks.value.map((t) => [t.id, t])))
  const get = (id: string) => byId.value.get(id)
  const pick = (ids: string[]) => ids.map(get).filter(Boolean) as Track[]

  const albums = computed(() => {
    const m = new Map<string, { name: string; artist: string; cover: string | null; tracks: Track[] }>()
    for (const t of allTracks.value) {
      const k = t.album || t.title
      if (!m.has(k)) m.set(k, { name: k, artist: t.artist, cover: t.coverUrl, tracks: [] })
      const a = m.get(k)!
      a.tracks.push(t)
      if (!a.cover) a.cover = t.coverUrl
    }
    return [...m.values()]
  })
  const artists = computed(() => {
    const m = new Map<string, { name: string; cover: string | null; tracks: Track[] }>()
    for (const t of allTracks.value) {
      if (!m.has(t.artist)) m.set(t.artist, { name: t.artist, cover: t.coverUrl, tracks: [] })
      m.get(t.artist)!.tracks.push(t)
    }
    return [...m.values()]
  })

  // ---- 离线缓存 ----
  const isOffline = (id: string) => id.startsWith('local:') || offlineIds.value.includes(id)
  async function syncOffline() { offlineIds.value = await off.cachedIds(tracks.value) }
  async function download(t: Track, signal?: AbortSignal) {
    if (isOffline(t.id) || progress.value[t.id] != null) return
    progress.value[t.id] = 0
    try {
      await off.cacheTrack(t, (p) => (progress.value[t.id] = p), signal)
      offlineIds.value.push(t.id)
    } finally {
      delete progress.value[t.id]
    }
  }
  async function downloadAll(list: Track[], onStep?: (i: number, n: number) => void, signal?: AbortSignal) {
    const todo = list.filter((t) => !isOffline(t.id))
    for (let i = 0; i < todo.length; i++) {
      if (signal?.aborted) break
      onStep?.(i + 1, todo.length)
      try { await download(todo[i], signal) } catch { if (signal?.aborted) break }
    }
    return todo.length
  }
  async function removeDownload(t: Track) {
    await off.removeCached(t)
    offlineIds.value = offlineIds.value.filter((x) => x !== t.id)
  }
  async function clearDownloads() { await off.clearCache(); offlineIds.value = [] }

  // ---- 本机音乐 ----
  async function importLocal(files: File[]) {
    const added = await off.importLocalFiles(files)
    localTracks.value = [...localTracks.value, ...added]
    return added.length
  }
  async function removeLocal(id: string) {
    await off.removeLocal(id)
    localTracks.value = localTracks.value.filter((t) => t.id !== id)
  }

  const usingOfflineSnapshot = ref(false)
  const catalogSyncedAt = ref<number | null>(null)

  async function clearAllLocal() {
    await db.clearLocalMusicStore()
    localTracks.value = []
  }

  async function refresh(opts: { notify?: boolean } = {}): Promise<boolean> {
    loading.value = true
    error.value = null
    await off.loadLocalTracks().then((l) => (localTracks.value = l)).catch(() => {})

    // 1. 优先瞬时读取 IndexedDB 本地曲库缓存，实现 0ms 首屏秒开
    if (!tracks.value.length) {
      const idbSnap = await db.loadCatalogSnapshot()
      if (idbSnap?.tracks.length) {
        tracks.value = idbSnap.tracks
        catalogSyncedAt.value = idbSnap.syncedAt
        void syncOffline()
      }
    }

    let syncedOnline = false
    try {
      try {
        const fresh = await loadCatalog()
        tracks.value = fresh
        const savedSnap = await db.saveCatalogSnapshot(fresh, getActiveAssetBase())
        catalogSyncedAt.value = savedSnap.syncedAt
        localStorage.setItem(KEY + ':catalog', JSON.stringify(fresh))
        usingOfflineSnapshot.value = false
        syncedOnline = true
      } catch (e) {
        // 断网或源不可达：依次回退 IndexedDB 快照与 localStorage 快照
        const idbSnap = await db.loadCatalogSnapshot()
        if (idbSnap?.tracks.length) {
          tracks.value = idbSnap.tracks
          catalogSyncedAt.value = idbSnap.syncedAt
        } else {
          const snap = localStorage.getItem(KEY + ':catalog')
          if (!snap) throw e
          tracks.value = JSON.parse(snap)
        }
        usingOfflineSnapshot.value = true
        toast('网络异常，当前展示本地缓存曲库')
      }
      void syncOffline()
      const ids = tracks.value.map((t) => t.id)
      if (knownIds.value === null) knownIds.value = ids
      else newIds.value = ids.filter((id) => !knownIds.value!.includes(id))
      if (opts.notify && syncedOnline) toast('线上曲库已同步')
    } catch (e) {
      error.value = (e as Error).message || '网络连接异常，无法加载曲库'
      if (opts.notify) toast('网络异常，曲库同步失败')
    } finally {
      loading.value = false
    }
    return syncedOnline
  }
  function dismissNew() {
    knownIds.value = tracks.value.map((t) => t.id)
    newIds.value = []
  }

  // ---- 喜爱、最近播放与个人播放统计 ----
  const isFav = (id: string) => favorites.value.includes(id)
  function toggleFav(id: string) {
    favorites.value = isFav(id) ? favorites.value.filter((x) => x !== id) : [id, ...favorites.value]
  }
  function addRecent(id: string) {
    recents.value = [id, ...recents.value.filter((x) => x !== id)].slice(0, 50)
  }
  function recordPlay(id: string) {
    stats.value.playCounts[id] = (stats.value.playCounts[id] ?? 0) + 1
    stats.value.lastPlayedAt[id] = Date.now()
  }
  function recordListenSeconds(sec: number) {
    if (!Number.isFinite(sec) || sec <= 0) return
    const add = Math.min(sec, 30)
    stats.value.listenSeconds = Math.round((stats.value.listenSeconds + add) * 10) / 10
    const day = todayKey()
    stats.value.dailySeconds[day] = Math.round(((stats.value.dailySeconds[day] ?? 0) + add) * 10) / 10
  }
  function getPlayCount(id: string) {
    return stats.value.playCounts[id] ?? 0
  }
  function clearStats() {
    stats.value = emptyStats()
  }

  const totalPlays = computed(() => Object.values(stats.value.playCounts).reduce((a, b) => a + b, 0))
  const topTracks = computed(() =>
    allTracks.value
      .map((track) => ({ track, count: stats.value.playCounts[track.id] ?? 0 }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count),
  )

  // ---- 搜索历史 ----
  function addSearchHistory(term: string) {
    const clean = term.trim()
    if (!clean) return
    searchHistory.value = [clean, ...searchHistory.value.filter((x) => x !== clean)].slice(0, 12)
  }
  function removeSearchHistory(term: string) {
    searchHistory.value = searchHistory.value.filter((x) => x !== term)
  }
  function clearSearchHistory() {
    searchHistory.value = []
  }

  // ---- 歌单管理、拖动排序与批量管理 ----
  function createPlaylist(name: string, trackIds: string[] = []) {
    const p = { id: safeUuid(), name: name.trim() || '新歌单', trackIds: [...new Set(trackIds)], createdAt: Date.now() }
    playlists.value.unshift(p)
    return p
  }
  function addToPlaylist(pid: string, tid: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p && !p.trackIds.includes(tid)) p.trackIds.push(tid)
  }
  function addManyToPlaylist(pid: string, tids: string[]) {
    const p = playlists.value.find((x) => x.id === pid)
    if (!p) return 0
    const before = p.trackIds.length
    p.trackIds = [...new Set([...p.trackIds, ...tids])]
    return p.trackIds.length - before
  }
  function removeFromPlaylist(pid: string, tid: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p) p.trackIds = p.trackIds.filter((x) => x !== tid)
  }
  function removeManyFromPlaylist(pid: string, tids: string[]) {
    const p = playlists.value.find((x) => x.id === pid)
    if (!p) return
    const drop = new Set(tids)
    p.trackIds = p.trackIds.filter((id) => !drop.has(id))
  }
  function reorderPlaylist(pid: string, fromIndex: number, toIndex: number) {
    const p = playlists.value.find((x) => x.id === pid)
    if (!p) return
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= p.trackIds.length || toIndex >= p.trackIds.length) return
    const next = [...p.trackIds]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    p.trackIds = next
  }
  function renamePlaylist(pid: string, name: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p && name.trim()) p.name = name.trim()
  }
  function deletePlaylist(pid: string) {
    playlists.value = playlists.value.filter((x) => x.id !== pid)
  }
  function batchAddFavorites(ids: string[]) {
    favorites.value = [...new Set([...ids, ...favorites.value])]
  }
  function batchRemoveFavorites(ids: string[]) {
    const drop = new Set(ids)
    favorites.value = favorites.value.filter((x) => !drop.has(x))
  }

  /** 导出/导入：兼容 Android 端 JSON 备份（v2 附带 stats 个人播放统计） */
  function exportJson() {
    return JSON.stringify(
      {
        app: 'ayer-starradio',
        version: 2,
        exportedAt: new Date().toISOString(),
        favorites: favorites.value,
        playlists: playlists.value,
        recents: recents.value,
        stats: stats.value,
      },
      null,
      2,
    )
  }

  function applyValidatedBackup(parsed: ParsedBackup, strategy: BackupConflictStrategy = 'merge') {
    const next = applyBackupPlan(
      { favorites: favorites.value, recents: recents.value, playlists: playlists.value, stats: stats.value },
      parsed,
      strategy,
    )
    favorites.value = next.favorites
    recents.value = next.recents
    playlists.value = next.playlists
    stats.value = next.stats
  }

  function importJson(text: string, strategy: BackupConflictStrategy = 'merge') {
    const res = validateBackupJson(text, playlists.value)
    if (!res.ok || !res.data) throw new Error(res.error || '备份文件格式无效')
    applyValidatedBackup(res.data, strategy)
    return res
  }

  return {
    localTracks, allTracks, offlineIds, progress, usingOfflineSnapshot, catalogSyncedAt, isOffline, download, downloadAll, removeDownload, clearDownloads, importLocal, removeLocal, clearAllLocal,
    tracks, loading, error, favorites, playlists, recents, newIds, albums, artists,
    stats, totalPlays, topTracks, recordPlay, recordListenSeconds, getPlayCount, clearStats,
    searchHistory, addSearchHistory, removeSearchHistory, clearSearchHistory,
    get, pick, refresh, dismissNew, isFav, toggleFav, addRecent,
    createPlaylist, addToPlaylist, addManyToPlaylist, removeFromPlaylist, removeManyFromPlaylist, reorderPlaylist, renamePlaylist, deletePlaylist,
    batchAddFavorites, batchRemoveFavorites,
    exportJson, importJson, applyValidatedBackup,
  }
})
