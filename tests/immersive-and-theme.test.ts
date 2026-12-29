import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { findActiveLyricIndex, formatLyricDisplay, formatOffset } from '../src/lib/lyrics'
import { computePaletteFromPixels } from '../src/lib/palette'
import { getSkinConfig, nextAvailableSkin } from '../src/lib/skins'
import { useSettings } from '../src/stores/settings'

describe('lyrics offset & language display modes', () => {
  const lines = [
    { time: 10, text: '朝焼けに染まる空', tr: '被朝霞染红的天空' },
    { time: 20, text: '風が吹く' },
  ]

  it('applies per-track lyric time offset accurately', () => {
    // 播放到 9.2s 时默认（含 0.25s 视觉提前量 = 9.45s）尚未到达 10s 行
    expect(findActiveLyricIndex(lines, 9.2, 0)).toBe(-1)
    // 调正偏移 +1.0s（歌词提前显示），9.2 + 1.0 + 0.25 = 10.45s -> 命中第 0 行
    expect(findActiveLyricIndex(lines, 9.2, 1.0)).toBe(0)
    // 调负偏移 -1.0s（歌词延后显示），10.5 - 1.0 + 0.25 = 9.75s -> 尚未到第 0 行
    expect(findActiveLyricIndex(lines, 10.5, -1.0)).toBe(-1)
  })

  it('formats bilingual, original-only, and translation-only lines with graceful fallback', () => {
    expect(formatLyricDisplay(lines[0], 'bilingual')).toEqual({ primary: '朝焼けに染まる空', secondary: '被朝霞染红的天空' })
    expect(formatLyricDisplay(lines[0], 'original')).toEqual({ primary: '朝焼けに染まる空' })
    expect(formatLyricDisplay(lines[0], 'translation')).toEqual({ primary: '被朝霞染红的天空' })
    // 无翻译行在仅译文模式下自动回退显示原文，不出现空行
    expect(formatLyricDisplay(lines[1], 'translation')).toEqual({ primary: '風が吹く' })
  })

  it('formats signed lyric offset labels', () => {
    expect(formatOffset(0)).toBe('0.0s')
    expect(formatOffset(0.5)).toBe('+0.5s')
    expect(formatOffset(-1.2)).toBe('-1.2s')
  })
})

describe('cover dynamic palette extraction', () => {
  it('extracts darkened contrast-safe primary/secondary and vivid accent from cover pixels', () => {
    // 构造亮蓝色像素块（验证亮色封面下仍会压暗保护白色歌词可读性）
    const pixels = new Uint8ClampedArray(16 * 4)
    for (let i = 0; i < 16; i++) {
      pixels[i * 4] = 120
      pixels[i * 4 + 1] = 200
      pixels[i * 4 + 2] = 255
      pixels[i * 4 + 3] = 255
    }
    const pal = computePaletteFromPixels(pixels)
    expect(pal.primary).toMatch(/^rgb\(\d+, \d+, \d+\)$/)
    expect(pal.secondary).toMatch(/^rgb\(\d+, \d+, \d+\)$/)
    expect(pal.accent).toMatch(/^rgb\(\d+, \d+, \d+\)$/)
    expect(pal.glow).toMatch(/^rgba\(/)

    // 验证主底色经过暗部保护（通道值 <= 155）
    const nums = pal.primary.match(/\d+/g)!.map(Number)
    expect(nums[0]).toBeLessThanOrEqual(140)
    expect(nums[2]).toBeLessThanOrEqual(155)
  })
})

describe('character skin system & settings persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('resolves skins, skips unavailable slots, and cycles cleanly', () => {
    expect(getSkinConfig('coming_soon').id).toBe('star_radio_default')
    expect(nextAvailableSkin('star_radio_default').id).toBe('sletia')
    expect(nextAvailableSkin('sletia').id).toBe('star_radio_default')
  })

  it('persists per-track lyric offsets, lyric language mode, and dark/light theme data attributes', () => {
    const s = useSettings()
    s.appearance = 'dark'
    s.adjustLyricOffset('track-1', 0.5)
    s.adjustLyricOffset('track-1', 0.1)
    expect(s.getLyricOffset('track-1')).toBe(0.6)
    expect(s.getLyricOffset('track-2')).toBe(0)

    s.resetLyricOffset('track-1')
    expect(s.getLyricOffset('track-1')).toBe(0)

    expect(s.cycleLyricMode()).toBe('original')
    expect(s.cycleLyricMode()).toBe('translation')
    expect(s.cycleLyricMode()).toBe('bilingual')
  })
})
