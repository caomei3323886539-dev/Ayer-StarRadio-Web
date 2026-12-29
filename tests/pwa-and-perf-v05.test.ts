import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getCdnHealthSnapshot,
  rankCdnBases,
  reportCdnFailure,
  reportCdnSuccess,
  resetCdnHealth,
} from '../src/lib/cdnHealth'
import { computeVirtualWindow } from '../src/lib/virtualList'
import { formatBytes } from '../src/lib/db'
import {
  probeBackgroundPlaybackSupport,
  syncMediaPlaybackState,
  syncMediaPositionState,
} from '../src/lib/backgroundAudio'
import {
  CURRENT_SHELL_CACHE,
  PROTECTED_COVER_CACHE_PREFIX,
  shouldDeleteSwCache,
} from '../src/lib/swCachePolicy'

describe('multi-CDN health & exponential backoff failover (v0.5.0)', () => {
  const bases = [
    'https://caomei3323886539-dev.github.io/Ayer-StarRadio/',
    'https://fastly.jsdelivr.net/gh/caomei3323886539-dev/Ayer-StarRadio@pages/radio-static-v2/',
    'https://gcore.jsdelivr.net/gh/caomei3323886539-dev/Ayer-StarRadio@pages/radio-static-v2/',
  ]

  beforeEach(() => {
    resetCdnHealth()
  })

  it('demotes failing CDN nodes into cooldown and ranks faster healthy nodes first', () => {
    const t0 = 1_000_000
    reportCdnFailure(bases[0], t0)
    reportCdnSuccess(bases[1], 180, t0)
    reportCdnSuccess(bases[2], 65, t0)

    const ranked = rankCdnBases(bases, t0 + 1_000)
    expect(ranked[0]).toBe(bases[2])
    expect(ranked[1]).toBe(bases[1])
    expect(ranked[2]).toBe(bases[0])

    const snap = getCdnHealthSnapshot(bases, t0 + 1_000)
    expect(snap[0].healthy).toBe(false)
    expect(snap[0].failures).toBe(1)
    expect(snap[2].healthy).toBe(true)
    expect(snap[2].lastLatencyMs).toBe(65)
  })

  it('recovers failed CDN nodes after exponential cooldown expires', () => {
    const t0 = 2_000_000
    reportCdnFailure(bases[0], t0) // 30s cooldown
    expect(getCdnHealthSnapshot([bases[0]], t0 + 29_999)[0].healthy).toBe(false)
    expect(getCdnHealthSnapshot([bases[0]], t0 + 30_001)[0].healthy).toBe(true)

    reportCdnFailure(bases[0], t0 + 31_000) // 60s cooldown on 2nd failure
    expect(getCdnHealthSnapshot([bases[0]], t0 + 31_000 + 50_000)[0].healthy).toBe(false)
    expect(getCdnHealthSnapshot([bases[0]], t0 + 31_000 + 61_000)[0].healthy).toBe(true)

    reportCdnSuccess(bases[0], 42, t0 + 100_000)
    expect(getCdnHealthSnapshot([bases[0]], t0 + 100_000)[0].failures).toBe(0)
  })
})

describe('virtual scroll window calculation (v0.5.0)', () => {
  it('computes visible slice with overscan and total height accurately', () => {
    const win = computeVirtualWindow({
      total: 200,
      itemHeight: 62,
      scrollTop: 620,
      viewportHeight: 620,
      overscan: 4,
    })
    expect(win.start).toBe(6)
    expect(win.end).toBe(24)
    expect(win.offsetY).toBe(6 * 62)
    expect(win.totalHeight).toBe(200 * 62)
  })

  it('clamps boundaries and handles empty lists safely', () => {
    expect(
      computeVirtualWindow({ total: 0, itemHeight: 62, scrollTop: 100, viewportHeight: 600 }),
    ).toEqual({ start: 0, end: 0, offsetY: 0, totalHeight: 0 })

    const bottom = computeVirtualWindow({
      total: 50,
      itemHeight: 60,
      scrollTop: 2800,
      viewportHeight: 600,
      overscan: 5,
    })
    expect(bottom.end).toBe(50)
    expect(bottom.start).toBeLessThan(50)
  })
})

describe('SW cover cache protection, byte formatting & background audio helpers (v0.5.0)', () => {
  it('preserves cover cache alongside offline audio cache and deletes old shell caches', () => {
    expect(shouldDeleteSwCache(`${PROTECTED_COVER_CACHE_PREFIX}v1`)).toBe(false)
    expect(shouldDeleteSwCache('ayer-web-shell-v4')).toBe(true)
    expect(shouldDeleteSwCache(CURRENT_SHELL_CACHE)).toBe(false)
  })

  it('formats byte sizes across units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe('2.50 GB')
  })

  it('syncs MediaSession playbackState and positionState safely and probes capabilities', () => {
    const setPositionState = vi.fn()
    const fakeMs: { playbackState: string; setPositionState: typeof setPositionState } = {
      playbackState: 'none',
      setPositionState,
    }
    Object.defineProperty(navigator, 'mediaSession', { value: fakeMs, configurable: true })

    syncMediaPlaybackState(true, true)
    expect(fakeMs.playbackState).toBe('playing')
    syncMediaPlaybackState(false, true)
    expect(fakeMs.playbackState).toBe('paused')
    syncMediaPlaybackState(false, false)
    expect(fakeMs.playbackState).toBe('none')

    syncMediaPositionState(180, 45, 1.25)
    expect(setPositionState).toHaveBeenCalledWith({ duration: 180, position: 45, playbackRate: 1.25 })

    // 非法时长不应调用 setPositionState
    setPositionState.mockClear()
    syncMediaPositionState(0, 10, 1)
    expect(setPositionState).not.toHaveBeenCalled()

    const report = probeBackgroundPlaybackSupport()
    expect(report.mediaSession).toBe(true)
    expect(report.positionState).toBe(true)
    expect(report.wakeKeepHint.length).toBeGreaterThan(0)
  })
})
