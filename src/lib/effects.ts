/** 音效预设：Web Audio 均衡器 + 混响，与 Android 端预设对应 */
export type PresetId = 'standard' | 'vocal' | 'night' | 'space'
export const PRESETS: { id: PresetId; name: string; desc: string }[] = [
  { id: 'standard', name: '原声标准', desc: '不做任何处理' },
  { id: 'vocal', name: '清澈人声', desc: '提升中高频，人声更通透' },
  { id: 'night', name: '深夜柔和低音', desc: '温暖低频，柔化高频' },
  { id: 'space', name: '星穹空间', desc: '空间混响，辽阔星空感' },
]
const EQ: Record<PresetId, [number, number, number]> = {
  standard: [0, 0, 0], vocal: [-2, 4, 2.5], night: [4, -1, -4], space: [2, 0, 2],
}

let ctx: AudioContext | null = null
let low: BiquadFilterNode, mid: BiquadFilterNode, high: BiquadFilterNode, wet: GainNode, dry: GainNode

/** 首次用户交互时绑定（需 audio.crossOrigin = 'anonymous'），失败时保持原声 */
export function attach(audio: HTMLAudioElement) {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true }
  try {
    ctx = new AudioContext()
    const src = ctx.createMediaElementSource(audio)
    low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 220
    mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2500; mid.Q.value = 0.9
    high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 7000
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 2.8)
    wet = ctx.createGain(); dry = ctx.createGain()
    src.connect(low).connect(mid).connect(high)
    high.connect(dry).connect(ctx.destination)
    high.connect(verb).connect(wet).connect(ctx.destination)
    return true
  } catch {
    ctx = null
    return false
  }
}

export function apply(id: PresetId) {
  if (!ctx) return
  const [l, m, h] = EQ[id]
  const t = ctx.currentTime
  low.gain.setTargetAtTime(l, t, 0.1)
  mid.gain.setTargetAtTime(m, t, 0.1)
  high.gain.setTargetAtTime(h, t, 0.1)
  wet.gain.setTargetAtTime(id === 'space' ? 0.35 : 0, t, 0.1)
  dry.gain.setTargetAtTime(id === 'space' ? 0.85 : 1, t, 0.1)
}

function impulse(c: AudioContext, sec: number) {
  const len = c.sampleRate * sec
  const b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  }
  return b
}
