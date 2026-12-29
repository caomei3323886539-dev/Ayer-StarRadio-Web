import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { applyBackupPlan, validateBackupJson } from '../src/lib/backup'
import type { Track } from '../src/lib/catalog'
import { useLibrary } from '../src/stores/library'
import { PLAYBACK_STATE_KEY, usePlayer } from '../src/stores/player'

vi.mock('../src/lib/offline', () => ({
  cachedIds: vi.fn().mockResolvedValue([]),
  loadLocalTracks: vi.fn().mockResolvedValue([]),
  cacheTrack: vi.fn(),
  removeCached: vi.fn(),
  clearCache: vi.fn(),
  playableUrl: vi.fn(async (t: Track) => t.audioUrl),
}))

class FakeAudio extends EventTarget {
  src = ''
  preload = 'auto'
  crossOrigin: string | null = null
  currentTime = 0
  duration = 200
  playbackRate = 1
  volume = 1
  paused = true
  error: { code: number } | null = null
  getAttribute(name: string) { return name === 'src' ? (this.src || null) : null }
  removeAttribute(name: string) { if (name === 'src') this.src = '' }
  play = async () => { this.paused = false; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')) }
  pause = () => { this.paused = true; this.dispatchEvent(new Event('pause')) }
}

function makeTrack(id: string): Track {
  return {
    id,
    title: `Track ${id}`,
    artist: '艾耶尔大陆',
    album: 'OST',
    audioUrl: `https://example.com/${id}.mp3`,
    coverUrl: null,
    lyrics: '',
    lyricsUrl: null,
    publishedAt: null,
    updatedAt: null,
  }
}

describe('backup validation & conflict resolution', () => {
  it('rejects empty, malformed, or unrelated JSON payloads', () => {
    expect(validateBackupJson('').ok).toBe(false)
    expect(validateBackupJson('{broken').ok).toBe(false)
    expect(validateBackupJson(JSON.stringify({ hello: 'world' })).ok).toBe(false)
  })

  it('detects playlist name conflicts and supports merge, keep_both, and overwrite strategies', () => {
    const existing = [{ id: 'p1', name: '星界精选', trackIds: ['t1', 't2'], createdAt: 1 }]
    const incomingText = JSON.stringify({
      favorites: ['t2', 't3'],
      recents: ['t3'],
      playlists: [{ id: 'p-imp', name: '星界精选', track_ids: ['t2', 't4'] }],
    })

    const res = validateBackupJson(incomingText, existing)
    expect(res.ok).toBe(true)
    expect(res.conflicts).toHaveLength(1)
    expect(res.conflicts[0]).toEqual({ name: '星界精选', localCount: 2, incomingCount: 2 })

    const base = {
      favorites: ['t1'],
      recents: ['t1'],
      playlists: existing,
      stats: { playCounts: {}, listenSeconds: 0, lastPlayedAt: {}, dailySeconds: {} },
    }

    const merged = applyBackupPlan(base, res.data!, 'merge')
    expect(merged.favorites).toEqual(['t1', 't2', 't3'])
    expect(merged.playlists).toHaveLength(1)
    expect(merged.playlists[0].trackIds).toEqual(['t1', 't2', 't4'])

    const keptBoth = applyBackupPlan(base, res.data!, 'keep_both')
    expect(keptBoth.playlists).toHaveLength(2)
    expect(keptBoth.playlists[1].name).toBe('星界精选 (导入)')
    expect(keptBoth.playlists[0].trackIds).toEqual(['t1', 't2'])

    const overwritten = applyBackupPlan(base, res.data!, 'overwrite')
    expect(overwritten.favorites).toEqual(['t2', 't3'])
    expect(overwritten.playlists).toHaveLength(1)
    expect(overwritten.playlists[0].trackIds).toEqual(['t2', 't4'])
  })
})

describe('playlist reorder, batch management, search history & listening stats', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('reorders playlist tracks and supports batch favorite/playlist mutations', () => {
    const lib = useLibrary()
    const pl = lib.createPlaylist('夜晚听歌', ['a', 'b', 'c', 'd'])
    lib.reorderPlaylist(pl.id, 3, 1)
    expect(lib.playlists[0].trackIds).toEqual(['a', 'd', 'b', 'c'])

    lib.batchAddFavorites(['a', 'c'])
    expect(lib.favorites).toEqual(['a', 'c'])
    lib.batchRemoveFavorites(['a'])
    expect(lib.favorites).toEqual(['c'])

    lib.addManyToPlaylist(pl.id, ['c', 'e'])
    expect(lib.playlists[0].trackIds).toEqual(['a', 'd', 'b', 'c', 'e'])
    lib.removeManyFromPlaylist(pl.id, ['d', 'b'])
    expect(lib.playlists[0].trackIds).toEqual(['a', 'c', 'e'])
  })

  it('maintains deduplicated search history capped at 12 items', () => {
    const lib = useLibrary()
    for (let i = 1; i <= 15; i++) lib.addSearchHistory(`kw-${i}`)
    expect(lib.searchHistory).toHaveLength(12)
    expect(lib.searchHistory[0]).toBe('kw-15')

    lib.addSearchHistory('kw-10')
    expect(lib.searchHistory[0]).toBe('kw-10')
    lib.removeSearchHistory('kw-10')
    expect(lib.searchHistory).not.toContain('kw-10')
    lib.clearSearchHistory()
    expect(lib.searchHistory).toEqual([])
  })

  it('records play counts and listen duration accurately', () => {
    const lib = useLibrary()
    lib.tracks = [makeTrack('t1'), makeTrack('t2')]
    lib.recordPlay('t1')
    lib.recordPlay('t1')
    lib.recordPlay('t2')
    lib.recordListenSeconds(12.5)
    lib.recordListenSeconds(7.5)

    expect(lib.totalPlays).toBe(3)
    expect(lib.stats.listenSeconds).toBe(20)
    expect(lib.topTracks[0].track.id).toBe('t1')
    expect(lib.topTracks[0].count).toBe(2)

    lib.clearStats()
    expect(lib.totalPlays).toBe(0)
    expect(lib.stats.listenSeconds).toBe(0)
  })
})

describe('playback queue persistence & resume position', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('Audio', FakeAudio)
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('persists queue/index/progress and restores them on next launch without autoplaying', async () => {
    const lib = useLibrary()
    lib.tracks = [makeTrack('s1'), makeTrack('s2'), makeTrack('s3')]
    const player = usePlayer()

    player.playList(lib.tracks, 1)
    await Promise.resolve()
    player.seek(64.5)
    player.persistSession(true)

    const saved = JSON.parse(localStorage.getItem(PLAYBACK_STATE_KEY)!)
    expect(saved.queueIds).toEqual(['s1', 's2', 's3'])
    expect(saved.index).toBe(1)
    expect(saved.time).toBe(64.5)

    // 模拟刷新页面后重新初始化 Pinia 与曲库，再恢复上次会话
    setActivePinia(createPinia())
    const lib2 = useLibrary()
    lib2.tracks = [makeTrack('s1'), makeTrack('s2'), makeTrack('s3')]
    const player2 = usePlayer()

    expect(player2.restoreSession()).toBe(true)
    expect(player2.queue.map((t) => t.id)).toEqual(['s1', 's2', 's3'])
    expect(player2.current?.id).toBe('s2')
    expect(player2.time).toBe(64.5)
    expect(player2.playing).toBe(false)
  })
})
