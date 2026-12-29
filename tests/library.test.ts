import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useLibrary } from '../src/stores/library'
import * as catalog from '../src/lib/catalog'
import { ui } from '../src/ui'

vi.mock('../src/lib/offline', () => ({
  cachedIds: vi.fn().mockResolvedValue([]),
  loadLocalTracks: vi.fn().mockResolvedValue([]),
  cacheTrack: vi.fn(),
  removeCached: vi.fn(),
  clearCache: vi.fn(),
  playableUrl: vi.fn(async (t: { audioUrl: string }) => t.audioUrl),
}))

describe('library store backup & offline catalog fallback', () => {
  beforeEach(() => {
    localStorage.clear()
    ui.toast = ''
    setActivePinia(createPinia())
  })

  it('merges and deduplicates Android-compatible JSON backups', () => {
    const lib = useLibrary()
    lib.toggleFav('t1')
    lib.createPlaylist('星界精选', ['t1'])

    lib.importJson(
      JSON.stringify({
        favorites: ['t1', 't2'],
        recents: ['t2', 't1', 't2'],
        playlists: [{ name: '星界精选', track_ids: ['t1', 't3'] }, { name: '新歌单', tracks: [{ id: 't4' }] }],
      }),
    )

    expect(lib.favorites).toEqual(['t1', 't2'])
    expect(lib.recents).toEqual(['t2', 't1'])
    expect(lib.playlists).toHaveLength(2)
    expect(lib.playlists.find((p) => p.name === '星界精选')?.trackIds).toEqual(['t1', 't3'])
    expect(lib.playlists.find((p) => p.name === '新歌单')?.trackIds).toEqual(['t4'])
  })

  it('falls back to cached catalog snapshot and notifies user on network failure', async () => {
    localStorage.setItem(
      'ayer-starradio-web:library:catalog',
      JSON.stringify([{ id: 'snap-1', title: 'Everblue', artist: '艾耶尔大陆', album: 'OST', audioUrl: 'https://x/1.mp3', coverUrl: null, lyrics: '', lyricsUrl: null, publishedAt: null, updatedAt: null }]),
    )
    vi.spyOn(catalog, 'loadCatalog').mockRejectedValueOnce(new Error('Network down'))

    const lib = useLibrary()
    const synced = await lib.refresh()

    expect(synced).toBe(false)
    expect(lib.usingOfflineSnapshot).toBe(true)
    expect(lib.tracks).toHaveLength(1)
    expect(lib.tracks[0].id).toBe('snap-1')
    expect(ui.toast).toContain('网络异常')
  })
})
