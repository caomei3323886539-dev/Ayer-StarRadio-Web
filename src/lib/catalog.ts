/**
 * 曲库：与 Android 端一致，读取 Ayer-StarRadio 仓库 pages/radio-static-v2 分支的 data/tracks.json。
 * 目录同步走低缓存实时源，资源走多 CDN 自动优选。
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

function pathOf(v: unknown): string | null {
  if (!v) return null
  if (typeof v === 'string') return v.trim() || null
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    for (const k of ['path', 'url', 'src']) if (typeof o[k] === 'string' && o[k]) return o[k] as string
  }
  return null
}

export function resolveAsset(p: string | null): string | null {
  if (!p) return null
  if (/^(https?:|blob:|data:)/.test(p)) return p
  return assetBase + p.replace(/^\.?\//, '')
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
  for (const base of CATALOG_BASES) {
    try {
      const r = await fetchWithTimeout(base + 'data/tracks.json')
      const json = await r.json()
      if (ASSET_BASES.includes(base)) assetBase = base
      return normalize(json)
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr ?? new Error('曲库加载失败')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalize(json: any): Track[] {
  const list: any[] = Array.isArray(json) ? json : json?.tracks ?? []
  return list
    .filter((t) => t && t.published !== false)
    .map((t) => {
      const id = t.track_id || t.id
      const audio = pathOf(t.audio) || t.audio_url
      if (!id || !audio) return null
      return {
        id,
        title: t.title || '未命名',
        artist: t.artist || '未知艺人',
        album: t.album || t.title || '',
        audioUrl: resolveAsset(audio)!,
        coverUrl: resolveAsset(pathOf(t.cover) || t.cover_url || null),
        lyrics: typeof t.lyrics === 'string' ? t.lyrics : '',
        lyricsUrl: t.lyrics_url || t.lrc_url || null,
        publishedAt: t.published_at ?? null,
        updatedAt: t.updated_at ?? null,
      } as Track
    })
    .filter(Boolean) as Track[]
}
