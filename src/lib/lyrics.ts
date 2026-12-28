export interface LyricLine {
  time: number
  text: string
  tr?: string
}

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

export function fmtTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}
