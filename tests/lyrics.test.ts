import { describe, expect, it } from 'vitest'
import { fmtTime, parseLrc } from '../src/lib/lyrics'

describe('lyrics parser & time formatter', () => {
  it('parses bilingual LRC with duplicate timestamps and [tr] prefix', () => {
    const lrc = [
      '[ti:Beyond the Blue]',
      '[offset:500]',
      '[00:10.00]朝焼けに染まる空',
      '[00:10.00]被朝霞染红的天空',
      '[00:15.50]風が吹く',
      '[00:15.50][tr]微风吹拂',
    ].join('\n')

    const lines = parseLrc(lrc)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toEqual({ time: 9.5, text: '朝焼けに染まる空', tr: '被朝霞染红的天空' })
    expect(lines[1]).toEqual({ time: 15, text: '風が吹く', tr: '微风吹拂' })
  })

  it('expands multi-timestamp chorus lines in chronological order', () => {
    const lines = parseLrc('[00:30.00][00:10.00]星明かりの約束')
    expect(lines.map((l) => l.time)).toEqual([10, 30])
    expect(lines[0].text).toBe('星明かりの約束')
  })

  it('formats playback seconds safely', () => {
    expect(fmtTime(0)).toBe('0:00')
    expect(fmtTime(65.9)).toBe('1:05')
    expect(fmtTime(-5)).toBe('0:00')
    expect(fmtTime(Number.NaN)).toBe('0:00')
  })
})
