import { rankCdnBases, reportCdnFailure, reportCdnSuccess } from './cdnHealth'

/**
 * 曲库：与 Android 端一致，读取 Ayer-StarRadio 仓库 pages/radio-static-v2 分支的 data/tracks.json。
 * 目录同步走低缓存实时源，资源走多 CDN 自动优选与健康度故障恢复。
 */
export interface Track {
  id: string
  title: string
  artist: string
  album: string
  audioUrl: string
  coverUrl: string | null
  lyrics: string
  lyricsUrl: string | null
  publishedAt: string | null
  updatedAt: string | null
}

const REPO = 'caomei3323886539-dev/Ayer-StarRadio'
const BRANCH = 'pages/radio-static-v2'

/** 目录（tracks.json）候选源：低缓存优先 */
export const CATALOG_BASES = [
  `https://caomei3323886539-dev.github.io/Ayer-StarRadio/`,
  `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`,
  `https://gh-proxy.com/https://raw.githubusercontent.com/${REPO}/${BRANCH}/`,
  `https://fastly.jsdelivr.net/gh/${REPO}@${BRANCH}/`,
]

/** 静态资源候选源 */
export const ASSET_BASES = [
  `https://caomei3323886539-dev.github.io/Ayer-StarRadio/`,
  `https://fastly.jsdelivr.net/gh/${REPO}@${BRANCH}/`,
  `https://gcore.jsdelivr.net/gh/${REPO}@${BRANCH}/`,
  `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/`,
]

let assetBase = ASSET_BASES[0]
export function getActiveAssetBase() {
  return assetBase
}

export function pathOf(v: unknown): string | null {
  if (!v) return null
  if (typeof v === 'string') return v.trim() || null
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    for (const k of ['path', 'url', 'src']) if (typeof o[k] === 'string' && (o[k] as string).trim()) return (o[k] as string).trim()
  }
  return null
}

export function resolveAsset(p: string | null, base = assetBase): string | null {
  if (!p) return null
  if (/^(https?:|blob:|data:)/.test(p)) return p
  return base + p.replace(/^\.?\//, '')
}

export function matchAssetBase(url: string): string | null {
  return [...ASSET_BASES, ...CATALOG_BASES].find((b) => url.startsWith(b)) ?? null
}

/** 根据当前音频/封面地址与实时 CDN 健康度生成故障转移候选列表（保持当前地址在首位或优先健康节点） */
export function candidateAssetUrls(url: string): string[] {
  if (!url || /^(blob:|data:)/.test(url)) return url ? [url] : []
  const matchedBase = matchAssetBase(url)
  if (!matchedBase) return [url]
  const rel = url.slice(matchedBase.length).replace(/^\.?\//, '')
  const ranked = rankCdnBases(ASSET_BASES)
  const all = [url, ...ranked.map((b) => b + rel)]
  return [...new Set(all)]
}

async function fetchWithTimeout(url: string, ms = 8000) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r
  } finally {
    clearTimeout(t)
  }
}

export async function loadCatalog(): Promise<Track[]> {
  let lastErr: unknown
  const orderedBases = rankCdnBases(CATALOG_BASES)
  for (const base of orderedBases) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
    try {
      const r = await fetchWithTimeout(base + 'data/tracks.json')
      const json = await r.json()
      const latency = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
      reportCdnSuccess(base, latency)
      if (ASSET_BASES.includes(base)) assetBase = base
      return normalizeCatalog(json, assetBase)
    } catch (e) {
      reportCdnFailure(base)
      lastErr = e
    }
  }
  throw lastErr ?? new Error('曲库加载失败')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeCatalog(json: any, base = assetBase): Track[] {
  const list: any[] = Array.isArray(json) ? json : json?.tracks ?? []
  return list
    .filter((t) => t && t.published !== false)
    .map((t) => {
      const id = t.track_id || t.id
      const audio = pathOf(t.audio) || t.audio_url
      if (!id || !audio) return null
      return {
        id: String(id),
        title: t.title || '未命名',
        artist: t.artist || '未知艺人',
        album: t.album || t.title || '',
        audioUrl: resolveAsset(audio, base)!,
        coverUrl: resolveAsset(pathOf(t.cover) || t.cover_url || null, base),
        lyrics: typeof t.lyrics === 'string' ? t.lyrics : '',
        lyricsUrl: resolveAsset(t.lyrics_url || t.lrc_url || null, base),
        publishedAt: t.published_at ?? null,
        updatedAt: t.updated_at ?? null,
      } as Track
    })
    .filter(Boolean) as Track[]
}
