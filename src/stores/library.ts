import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { loadCatalog, type Track } from '../lib/catalog'
import * as off from '../lib/offline'
import { toast } from '../ui'

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
  createdAt: number
}

const KEY = 'ayer-starradio-web:library'

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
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
  const newIds = ref<string[]>([])

  watch([favorites, playlists, recents, knownIds], () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ favorites: favorites.value, playlists: playlists.value, recents: recents.value, knownIds: knownIds.value }),
    )
  }, { deep: true })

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

  async function refresh(opts: { notify?: boolean } = {}): Promise<boolean> {
    loading.value = true
    error.value = null
    off.loadLocalTracks().then((l) => (localTracks.value = l)).catch(() => {})
    let syncedOnline = false
    try {
      try {
        tracks.value = await loadCatalog()
        localStorage.setItem(KEY + ':catalog', JSON.stringify(tracks.value))
        usingOfflineSnapshot.value = false
        syncedOnline = true
      } catch (e) {
        // 断网或源不可达：回退上次的曲库快照并明确提示用户
        const snap = localStorage.getItem(KEY + ':catalog')
        if (!snap) throw e
        tracks.value = JSON.parse(snap)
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

  const isFav = (id: string) => favorites.value.includes(id)
  function toggleFav(id: string) {
    favorites.value = isFav(id) ? favorites.value.filter((x) => x !== id) : [id, ...favorites.value]
  }
  function addRecent(id: string) {
    recents.value = [id, ...recents.value.filter((x) => x !== id)].slice(0, 50)
  }

  function createPlaylist(name: string, trackIds: string[] = []) {
    const p = { id: crypto.randomUUID(), name: name.trim() || '新歌单', trackIds, createdAt: Date.now() }
    playlists.value.unshift(p)
    return p
  }
  function addToPlaylist(pid: string, tid: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p && !p.trackIds.includes(tid)) p.trackIds.push(tid)
  }
  function removeFromPlaylist(pid: string, tid: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p) p.trackIds = p.trackIds.filter((x) => x !== tid)
  }
  function renamePlaylist(pid: string, name: string) {
    const p = playlists.value.find((x) => x.id === pid)
    if (p && name.trim()) p.name = name.trim()
  }
  function deletePlaylist(pid: string) {
    playlists.value = playlists.value.filter((x) => x.id !== pid)
  }

  /** 导出/导入：与 Android 端 JSON 备份兼容（favorites / playlists / recents） */
  function exportJson() {
    return JSON.stringify(
      { app: 'ayer-starradio', version: 1, exportedAt: new Date().toISOString(), favorites: favorites.value, playlists: playlists.value, recents: recents.value },
      null,
      2,
    )
  }
  function importJson(text: string) {
    const d = JSON.parse(text)
    const uniq = (a: string[]) => [...new Set(a)]
    if (Array.isArray(d.favorites)) favorites.value = uniq([...favorites.value, ...d.favorites.map(String)])
    if (Array.isArray(d.recents)) recents.value = uniq([...recents.value, ...d.recents.map(String)]).slice(0, 50)
    if (Array.isArray(d.playlists)) {
      for (const p of d.playlists) {
        const ids: string[] = (p.trackIds ?? p.track_ids ?? p.tracks ?? []).map((x: unknown) => (typeof x === 'string' ? x : (x as { id: string })?.id)).filter(Boolean)
        const exist = playlists.value.find((x) => x.id === p.id || x.name === p.name)
        if (exist) exist.trackIds = uniq([...exist.trackIds, ...ids])
        else playlists.value.push({ id: p.id || crypto.randomUUID(), name: p.name || '导入歌单', trackIds: ids, createdAt: p.createdAt || Date.now() })
      }
    }
  }

  return {
    localTracks, allTracks, offlineIds, progress, usingOfflineSnapshot, isOffline, download, downloadAll, removeDownload, clearDownloads, importLocal, removeLocal,
    tracks, loading, error, favorites, playlists, recents, newIds, albums, artists,
    get, pick, refresh, dismissNew, isFav, toggleFav, addRecent,
    createPlaylist, addToPlaylist, removeFromPlaylist, renamePlaylist, deletePlaylist, exportJson, importJson,
  }
})
