import { get, set, del, keys, createStore } from 'idb-keyval'
import { candidateAssetUrls, matchAssetBase, type Track } from './catalog'
import { reportCdnFailure, reportCdnSuccess } from './cdnHealth'
import { resolveCachedCover } from './coverCache'
import { safeUuid } from './compat'

/** 离线缓存：使用 Cache Storage 保存线上音频，断网时直接从缓存生成 blob URL 播放 */
export const AUDIO_CACHE = 'ayer-offline-audio-v1'

export async function isCached(url: string) {
  const c = await caches.open(AUDIO_CACHE)
  return !!(await c.match(url))
}

export async function cachedIds(tracks: Track[]) {
  const c = await caches.open(AUDIO_CACHE)
  const ks = new Set((await c.keys()).map((r) => r.url))
  return tracks.filter((t) => ks.has(t.audioUrl)).map((t) => t.id)
}

/** 下载并缓存（支持多 CDN 线路自动故障恢复），onProgress 回调 0–1 */
export async function cacheTrack(t: Track, onProgress?: (p: number) => void, signal?: AbortSignal) {
  const c = await caches.open(AUDIO_CACHE)
  const candidates = candidateAssetUrls(t.audioUrl)
  let lastErr: unknown

  for (const url of candidates) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const base = matchAssetBase(url)
    const t0 = performance.now()
    try {
      const r = await fetch(url, { signal, mode: 'cors' })
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`)
      const total = Number(r.headers.get('content-length')) || 0
      const reader = r.body.getReader()
      const chunks: Uint8Array[] = []
      let got = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        got += value.length
        if (total) onProgress?.(got / total)
      }
      const blob = new Blob(chunks as BlobPart[], { type: r.headers.get('content-type') || 'audio/mpeg' })
      await c.put(t.audioUrl, new Response(blob, { headers: { 'content-type': blob.type, 'content-length': String(blob.size) } }))
      if (base) reportCdnSuccess(base, performance.now() - t0)
      if (t.coverUrl) void resolveCachedCover(t.coverUrl)
      return
    } catch (e) {
      if (signal?.aborted) throw e
      if (base) reportCdnFailure(base)
      lastErr = e
    }
  }
  throw lastErr ?? new Error('离线缓存下载失败')
}

export async function removeCached(t: Track) {
  const c = await caches.open(AUDIO_CACHE)
  await c.delete(t.audioUrl)
}

export async function clearCache() { await caches.delete(AUDIO_CACHE) }

export async function cacheSize() {
  const c = await caches.open(AUDIO_CACHE)
  let n = 0
  for (const req of await c.keys()) {
    const r = await c.match(req)
    n += Number(r?.headers.get('content-length')) || 0
  }
  return n
}

/** 返回可播放地址：已缓存则返回 blob URL */
let lastBlob: string | null = null
export async function playableUrl(t: Track) {
  if (t.id.startsWith('local:')) return t.audioUrl
  try {
    const c = await caches.open(AUDIO_CACHE)
    const r = await c.match(t.audioUrl)
    if (r) {
      if (lastBlob) URL.revokeObjectURL(lastBlob)
      lastBlob = URL.createObjectURL(await r.blob())
      return lastBlob
    }
  } catch { /* 忽略 */ }
  return t.audioUrl
}

// ---------- 本机音乐（IndexedDB 保存文件本体） ----------
const localStore = createStore('ayer-local-music', 'files')
interface LocalRecord { id: string; title: string; artist: string; album: string; lyrics: string; file: Blob; cover?: Blob; addedAt: number }

export async function loadLocalTracks(): Promise<Track[]> {
  const out: Track[] = []
  for (const k of await keys(localStore)) {
    const r = await get<LocalRecord>(k, localStore)
    if (r) out.push(recordToTrack(r))
  }
  return out.sort((a, b) => a.title.localeCompare(b.title, 'zh'))
}

function recordToTrack(r: LocalRecord): Track {
  return {
    id: r.id, title: r.title, artist: r.artist, album: r.album, lyrics: r.lyrics, lyricsUrl: null,
    audioUrl: URL.createObjectURL(r.file), coverUrl: r.cover ? URL.createObjectURL(r.cover) : null,
    publishedAt: null, updatedAt: null,
  }
}

/** 导入本地文件：audio/* 与同名 .lrc 歌词配对，读取 ID3v2 标题/艺人/专辑/封面 */
export async function importLocalFiles(files: File[]): Promise<Track[]> {
  const lrcs = new Map<string, File>()
  for (const f of files) if (/\.lrc$/i.test(f.name)) lrcs.set(base(f.name), f)
  const added: Track[] = []
  for (const f of files) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|flac|wav|m4a|ogg|aac|opus)$/i.test(f.name)) continue
    const tag = await readId3(f).catch(() => ({} as Id3))
    const [fa, ft] = base(f.name).includes(' - ') ? base(f.name).split(' - ', 2) : ['', base(f.name)]
    const lrc = lrcs.get(base(f.name))
    const rec: LocalRecord = {
      id: 'local:' + safeUuid(),
      title: tag.title || ft, artist: tag.artist || fa || '本机音乐', album: tag.album || '本机音乐',
      lyrics: lrc ? await lrc.text() : tag.lyrics || '', file: f, cover: tag.cover, addedAt: Date.now(),
    }
    await set(rec.id, rec, localStore)
    added.push(recordToTrack(rec))
  }
  return added
}
export async function removeLocal(id: string) { await del(id, localStore) }

const base = (n: string) => n.replace(/\.[^.]+$/, '')

interface Id3 { title?: string; artist?: string; album?: string; lyrics?: string; cover?: Blob }
async function readId3(f: File): Promise<Id3> {
  const head = new Uint8Array(await f.slice(0, 10).arrayBuffer())
  if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return {}
  const ver = head[3]
  const size = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f)
  const buf = new Uint8Array(await f.slice(10, 10 + size).arrayBuffer())
  const out: Id3 = {}
  let p = 0
  while (p + 10 < buf.length) {
    const id = String.fromCharCode(...buf.slice(p, p + 4))
    if (!/^[A-Z0-9]{4}$/.test(id)) break
    const s = ver === 4
      ? ((buf[p + 4] & 0x7f) << 21) | ((buf[p + 5] & 0x7f) << 14) | ((buf[p + 6] & 0x7f) << 7) | (buf[p + 7] & 0x7f)
      : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7]
    const data = buf.slice(p + 10, p + 10 + s)
    p += 10 + s
    if (id === 'TIT2') out.title = decodeText(data)
    else if (id === 'TPE1') out.artist = decodeText(data)
    else if (id === 'TALB') out.album = decodeText(data)
    else if (id === 'USLT') out.lyrics = decodeText(new Uint8Array([data[0], ...skipDesc(data.slice(4), data[0])]))
    else if (id === 'APIC') {
      const enc = data[0]
      let i = 1
      while (data[i]) i++
      const mime = new TextDecoder().decode(data.slice(1, i)) || 'image/jpeg'
      i += 2 // 结束符 + 图片类型
      const rest = skipDesc(data.slice(i), enc)
      out.cover = new Blob([rest as BlobPart], { type: mime })
    }
  }
  return out
}
function skipDesc(d: Uint8Array, enc: number) {
  if (enc === 1 || enc === 2) { for (let i = 0; i + 1 < d.length; i += 2) if (!d[i] && !d[i + 1]) return d.slice(i + 2) }
  else { const i = d.indexOf(0); if (i >= 0) return d.slice(i + 1) }
  return d
}
function decodeText(d: Uint8Array) {
  const enc = d[0]
  const body = d.slice(1)
  const label = enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : enc === 3 ? 'utf-8' : 'gbk'
  try { return new TextDecoder(label).decode(body).replace(/\0+$/g, '').replace(/^\uFEFF/, '').trim() } catch { return '' }
}
