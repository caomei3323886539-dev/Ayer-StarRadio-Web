import type { Playlist } from '../stores/library'

export type BackupConflictStrategy = 'merge' | 'overwrite' | 'keep_both'

export interface BackupStats {
  playCounts: Record<string, number>
  listenSeconds: number
  lastPlayedAt: Record<string, number>
  dailySeconds: Record<string, number>
}

export interface ParsedBackup {
  app: string
  version: number
  exportedAt: string | null
  favorites: string[]
  recents: string[]
  playlists: Playlist[]
  stats?: BackupStats
}

export interface PlaylistConflict {
  name: string
  localCount: number
  incomingCount: number
}

export interface BackupValidationResult {
  ok: boolean
  error?: string
  warnings: string[]
  data?: ParsedBackup
  conflicts: PlaylistConflict[]
}

const uniq = (a: string[]) => [...new Set(a.filter(Boolean))]

/** 解析并校验导入的 JSON 备份（兼容 Web 与 Android 端格式） */
export function validateBackupJson(text: string, existingPlaylists: Playlist[] = []): BackupValidationResult {
  if (!text || !text.trim()) {
    return { ok: false, error: '备份文件内容为空', warnings: [], conflicts: [] }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let raw: any
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'JSON 格式解析失败，请确认文件未损坏', warnings: [], conflicts: [] }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '备份根节点必须是 JSON 对象', warnings: [], conflicts: [] }
  }

  const hasAnyKnownField =
    Array.isArray(raw.favorites) ||
    Array.isArray(raw.playlists) ||
    Array.isArray(raw.recents) ||
    (raw.stats && typeof raw.stats === 'object')

  if (!hasAnyKnownField) {
    return { ok: false, error: '未在文件中发现收藏、歌单、最近播放或统计数据', warnings: [], conflicts: [] }
  }

  const warnings: string[] = []
  const favorites = Array.isArray(raw.favorites)
    ? uniq(raw.favorites.map((x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim() : '')))
    : []
  const recents = Array.isArray(raw.recents)
    ? uniq(raw.recents.map((x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim() : ''))).slice(0, 50)
    : []

  const playlists: Playlist[] = []
  if (Array.isArray(raw.playlists)) {
    raw.playlists.forEach((p: unknown, idx: number) => {
      if (!p || typeof p !== 'object') {
        warnings.push(`已跳过第 ${idx + 1} 个无效歌单条目`)
        return
      }
      const o = p as Record<string, unknown>
      const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim() : `导入歌单 ${idx + 1}`
      const rawTracks = (o.trackIds ?? o.track_ids ?? o.tracks) as unknown
      const ids = Array.isArray(rawTracks)
        ? uniq(
            rawTracks
              .map((x) => (typeof x === 'string' ? x.trim() : (x as { id?: string; track_id?: string })?.id || (x as { track_id?: string })?.track_id || ''))
              .filter(Boolean),
          )
        : []
      playlists.push({
        id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `imp-${idx}-${Date.now()}`,
        name,
        trackIds: ids,
        createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : Date.now(),
      })
    })
  } else if (raw.playlists !== undefined) {
    warnings.push('playlists 字段格式异常，已忽略')
  }

  let stats: BackupStats | undefined
  if (raw.stats && typeof raw.stats === 'object') {
    const st = raw.stats as Record<string, unknown>
    const cleanNumMap = (v: unknown) => {
      const out: Record<string, number> = {}
      if (v && typeof v === 'object') {
        for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
          if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out[k] = n
        }
      }
      return out
    }
    stats = {
      playCounts: cleanNumMap(st.playCounts),
      listenSeconds: typeof st.listenSeconds === 'number' && Number.isFinite(st.listenSeconds) && st.listenSeconds >= 0 ? st.listenSeconds : 0,
      lastPlayedAt: cleanNumMap(st.lastPlayedAt),
      dailySeconds: cleanNumMap(st.dailySeconds),
    }
  }

  // 检测同名或同 ID 歌单冲突
  const conflicts: PlaylistConflict[] = []
  for (const inc of playlists) {
    const match = existingPlaylists.find((e) => e.id === inc.id || e.name === inc.name)
    if (match) {
      conflicts.push({
        name: inc.name,
        localCount: match.trackIds.length,
        incomingCount: inc.trackIds.length,
      })
    }
  }

  return {
    ok: true,
    warnings,
    conflicts,
    data: {
      app: typeof raw.app === 'string' ? raw.app : 'ayer-starradio',
      version: typeof raw.version === 'number' ? raw.version : 1,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
      favorites,
      recents,
      playlists,
      stats,
    },
  }
}

/** 根据用户选择的冲突策略生成最终数据（纯函数，可直接单测） */
export function applyBackupPlan(
  current: { favorites: string[]; recents: string[]; playlists: Playlist[]; stats: BackupStats },
  incoming: ParsedBackup,
  strategy: BackupConflictStrategy,
): { favorites: string[]; recents: string[]; playlists: Playlist[]; stats: BackupStats } {
  if (strategy === 'overwrite') {
    return {
      favorites: [...incoming.favorites],
      recents: [...incoming.recents],
      playlists: incoming.playlists.map((p) => ({ ...p, trackIds: [...p.trackIds] })),
      stats: incoming.stats
        ? {
            playCounts: { ...incoming.stats.playCounts },
            listenSeconds: incoming.stats.listenSeconds,
            lastPlayedAt: { ...incoming.stats.lastPlayedAt },
            dailySeconds: { ...incoming.stats.dailySeconds },
          }
        : current.stats,
    }
  }

  const favorites = uniq([...current.favorites, ...incoming.favorites])
  const recents = uniq([...current.recents, ...incoming.recents]).slice(0, 50)
  const playlists = current.playlists.map((p) => ({ ...p, trackIds: [...p.trackIds] }))

  for (const inc of incoming.playlists) {
    const exist = playlists.find((e) => e.id === inc.id || e.name === inc.name)
    if (!exist) {
      playlists.push({ ...inc, trackIds: [...inc.trackIds] })
    } else if (strategy === 'merge') {
      exist.trackIds = uniq([...exist.trackIds, ...inc.trackIds])
    } else if (strategy === 'keep_both') {
      let copyName = `${inc.name} (导入)`
      let n = 2
      while (playlists.some((e) => e.name === copyName)) {
        copyName = `${inc.name} (导入 ${n++})`
      }
      playlists.push({
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${inc.id}-copy-${Date.now()}`,
        name: copyName,
        trackIds: [...inc.trackIds],
        createdAt: inc.createdAt || Date.now(),
      })
    }
  }

  const stats: BackupStats = {
    playCounts: { ...current.stats.playCounts },
    listenSeconds: current.stats.listenSeconds,
    lastPlayedAt: { ...current.stats.lastPlayedAt },
    dailySeconds: { ...current.stats.dailySeconds },
  }
  if (incoming.stats) {
    for (const [k, v] of Object.entries(incoming.stats.playCounts)) {
      stats.playCounts[k] = Math.max(stats.playCounts[k] ?? 0, v)
    }
    for (const [k, v] of Object.entries(incoming.stats.lastPlayedAt)) {
      stats.lastPlayedAt[k] = Math.max(stats.lastPlayedAt[k] ?? 0, v)
    }
    for (const [k, v] of Object.entries(incoming.stats.dailySeconds)) {
      stats.dailySeconds[k] = Math.max(stats.dailySeconds[k] ?? 0, v)
    }
    stats.listenSeconds = Math.max(stats.listenSeconds, incoming.stats.listenSeconds)
  }

  return { favorites, recents, playlists, stats }
}
