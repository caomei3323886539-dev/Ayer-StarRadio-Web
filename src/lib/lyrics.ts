export interface LyricLine {
  time: number
  text: string
  tr?: string
}

export type LyricDisplayMode = 'bilingual' | 'original' | 'translation'

/** 解析 LRC：支持多时间戳、[tr] 翻译行、以及同时间戳的第二行视为翻译 */
export function parseLrc(src: string): LyricLine[] {
  if (!src) return []
  let offset = 0
  const out: LyricLine[] = []
  for (const raw of src.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*(-?\d+)\]/i)
    if (off) { offset = Number(off[1]) / 1000; continue }
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)\]/g)]
    if (!stamps.length) continue
    let text = raw.replace(/\[(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)\]/g, '').trim()
    const isTr = /^\[tr\]/i.test(text)
    text = text.replace(/^\[tr\]/i, '').trim()
    for (const s of stamps) {
      const time = Number(s[1]) * 60 + Number(s[2]) - offset
      const prev = out.find((l) => Math.abs(l.time - time) < 0.01)
      if (prev && (isTr || !prev.tr)) prev.tr = text
      else if (isTr && out.length) out[out.length - 1].tr = text
      else out.push({ time, text })
    }
  }
  return out.filter((l) => l.text || l.tr).sort((a, b) => a.time - b.time)
}

/**
 * 计算当前高亮歌词行索引：
 * - offsetSec > 0 表示歌词整体提前显示（例如音频比歌词慢时调正值）
 * - offsetSec < 0 表示歌词整体延后显示
 * - leadSec 默认 0.25s 视觉提前量
 */
export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number, offsetSec = 0, leadSec = 0.25): number {
  if (!lines.length) return -1
  const target = currentTimeSec + offsetSec + leadSec
  let idx = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= target) idx = i
    else break
  }
  return idx
}

/** 根据原文 / 翻译 / 双语模式返回主副行文本（无翻译时智能回退原文） */
export function formatLyricDisplay(line: LyricLine, mode: LyricDisplayMode): { primary: string; secondary?: string } {
  const orig = line.text.trim()
  const tr = line.tr?.trim() || ''
  if (mode === 'original') return { primary: orig || tr }
  if (mode === 'translation') return { primary: tr || orig }
  return {
    primary: orig || tr,
    secondary: tr && tr !== orig ? tr : undefined,
  }
}

export function formatOffset(sec: number): string {
  const rounded = Math.round(sec * 10) / 10
  if (rounded === 0) return '0.0s'
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}s`
}

export function fmtTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}
