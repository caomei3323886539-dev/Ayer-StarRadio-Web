import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { Track } from '../src/lib/catalog'
import { ASSET_BASES } from '../src/lib/catalog'
import { useLibrary } from '../src/stores/library'
import { RECENT_RECORD_DELAY_MS, usePlayer } from '../src/stores/player'
import { ui } from '../src/ui'

vi.mock('../src/lib/offline', () => ({
  cachedIds: vi.fn().mockResolvedValue([]),
  loadLocalTracks: vi.fn().mockResolvedValue([]),
  cacheTrack: vi.fn(),
  removeCached: vi.fn(),
  clearCache: vi.fn(),
  playableUrl: vi.fn(async (t: Track) => t.audioUrl),
}))

/** 轻量可控的 HTMLAudioElement 替身，用于精确模拟播放成功、失败、MediaError 与事件时序 */
class FakeAudio extends EventTarget {
  src = ''
  preload = 'auto'
  crossOrigin: string | null = null
  currentTime = 0
  duration = 180
  playbackRate = 1
  volume = 1
  paused = true
  error: { code: number } | null = null
  playImpl: () => Promise<void> = async () => {
    this.paused = false
    this.dispatchEvent(new Event('play'))
    this.dispatchEvent(new Event('playing'))
  }

  getAttribute(name: string) {
    return name === 'src' ? (this.src || null) : null
  }
  removeAttribute(name: string) {
    if (name === 'src') this.src = ''
  }
  play() {
    return this.playImpl()
  }
  pause() {
    this.paused = true
    this.dispatchEvent(new Event('pause'))
  }
}

let lastAudio: FakeAudio

function makeTrack(id: string, extra: Partial<Track> = {}): Track {
  return {
    id,
    title: `Song ${id}`,
    artist: '艾耶尔大陆',
    album: 'Album',
    audioUrl: `${ASSET_BASES[0]}music/${id}.mp3`,
    coverUrl: null,
    lyrics: '',
    lyricsUrl: null,
    publishedAt: null,
    updatedAt: null,
    ...extra,
  }
}

const flush = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

describe('player store v0.2.1 stability', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    ui.toast = ''
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    vi.stubGlobal(
      'Audio',
      class extends FakeAudio {
        constructor() {
          super()
          // eslint-disable-next-line @typescript-eslint/no-this-alias
          lastAudio = this
        }
      },
    )
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reactively updates upNext on playNext, addToQueue, removeFromQueue, and toggleShuffle', async () => {
    const player = usePlayer()
    const list = [makeTrack('1'), makeTrack('2'), makeTrack('3'), makeTrack('4')]
    player.playList(list, 0)
    await flush()

    expect(player.upNext.map((t) => t.id)).toEqual(['2', '3', '4'])

    // 插入下一首播放，响应式计算属性应立即体现
    player.playNext(makeTrack('next-x'))
    expect(player.upNext.map((t) => t.id)).toEqual(['next-x', '2', '3', '4'])

    // 追加到队尾
    player.addToQueue(makeTrack('tail-y'))
    expect(player.upNext.map((t) => t.id)).toEqual(['next-x', '2', '3', '4', 'tail-y'])

    // 从待播清单移除指定项
    const targetEntry = player.upNextEntries[0]
    player.removeFromQueue(targetEntry.queueIndex)
    expect(player.upNext.map((t) => t.id)).toEqual(['2', '3', '4', 'tail-y'])

    // 切换随机播放再切回顺序播放，order 与 upNext 均响应式同步
    player.toggleShuffle()
    expect(player.upNext).toHaveLength(4)
    player.toggleShuffle()
    expect(player.upNext.map((t) => t.id)).toEqual(['2', '3', '4', 'tail-y'])
  })

  it('surfaces error and toast when play() is blocked or fails', async () => {
    const player = usePlayer()
    lastAudio.playImpl = async () => {
      const err = new Error('Autoplay blocked')
      err.name = 'NotAllowedError'
      throw err
    }

    player.playList([makeTrack('blocked')], 0)
    await flush()

    expect(player.playing).toBe(false)
    expect(player.playError).toContain('自动播放')
    expect(ui.toast).toContain('自动播放')
  })

  it('listens to audio error events, tries CDN failover, and notifies user when all mirrors fail', async () => {
    const player = usePlayer()
    const t = makeTrack('net-fail')
    player.playList([t], 0)
    await flush()

    // 第一次触发网络错误：应自动切换到第二个 CDN 节点
    expect(lastAudio.src).toBe(`${ASSET_BASES[0]}music/net-fail.mp3`)
    lastAudio.error = { code: 2 }
    lastAudio.dispatchEvent(new Event('error'))
    expect(lastAudio.src).toBe(`${ASSET_BASES[1]}music/net-fail.mp3`)

    // 耗尽其余所有备用线路后，应停止播放并提示错误
    for (let i = 1; i < ASSET_BASES.length; i++) {
      lastAudio.error = { code: 2 }
      lastAudio.dispatchEvent(new Event('error'))
    }
    expect(player.playing).toBe(false)
    expect(player.playError).toContain('网络')
    expect(ui.toast).toContain('Song net-fail')
  })

  it('prevents stale remote lyrics from overwriting current song during rapid track switching', async () => {
    let resolveSlowA!: (val: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveSlowA = resolve
          }),
      ),
    )

    const player = usePlayer()
    const songA = makeTrack('A', { lyrics: '', lyricsUrl: 'https://example.com/a.lrc' })
    const songB = makeTrack('B', { lyrics: '[00:01.00]Song B Lyric' })

    player.playList([songA, songB], 0)
    await flush()
    // 快速切到下一首 B
    player.next()
    await flush()
    expect(player.current?.id).toBe('B')
    expect(player.lyrics[0]?.text).toBe('Song B Lyric')

    // 此时上一首 A 的慢速远程歌词才返回，绝不能覆盖 B 的歌词
    resolveSlowA(new Response('[00:01.00]Stale Song A Lyric', { status: 200 }))
    await flush()
    expect(player.lyrics[0]?.text).toBe('Song B Lyric')
  })

  it('records recents only after playback stabilizes, ignoring failed or rapidly skipped tracks', async () => {
    const lib = useLibrary()
    const player = usePlayer()

    // 1) 播放失败的歌曲不应记入最近播放
    lastAudio.playImpl = async () => {
      const err = new Error('NotAllowed')
      err.name = 'NotAllowedError'
      throw err
    }
    player.playList([makeTrack('fail-1'), makeTrack('skip-2'), makeTrack('listen-3')], 0)
    await flush()
    vi.advanceTimersByTime(RECENT_RECORD_DELAY_MS + 500)
    expect(lib.recents).toEqual([])

    // 2) 恢复正常播放，但切到 skip-2 后 300ms 内立刻切到 listen-3：skip-2 不应被记入
    lastAudio.playImpl = async () => {
      lastAudio.paused = false
      lastAudio.dispatchEvent(new Event('play'))
      lastAudio.dispatchEvent(new Event('playing'))
    }
    player.next() // -> skip-2
    await flush()
    vi.advanceTimersByTime(300)
    expect(lib.recents).toEqual([])

    player.next() // -> listen-3
    await flush()
    vi.advanceTimersByTime(RECENT_RECORD_DELAY_MS + 100)
    expect(lib.recents).toEqual(['listen-3'])
  })

  it('immediately warns when attempting to play an uncached online track while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    const player = usePlayer()

    player.playList([makeTrack('uncached-offline')], 0)
    await flush()

    expect(player.playing).toBe(false)
    expect(player.playError).toContain('离线')
    expect(ui.toast).toContain('离线')
  })
})
