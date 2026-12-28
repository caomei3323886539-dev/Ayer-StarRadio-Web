<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Track } from '../lib/catalog'
import type { LyricLine } from '../lib/lyrics'
import { toast } from '../ui'
import Icon from './Icon.vue'

const props = defineProps<{
  track: Track
  lines: LyricLine[]
  initialIndex: number
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

const MAX_LINES = 4
const BRAND_FOOTER = '星音电台 · Ayer StarRadio'

const selected = ref<number[]>([])
const previewUrl = ref('')
const canNativeShare = ref(false)
let loadedCover: HTMLImageElement | null = null
let palette = { primary: '#2d3f66', secondary: '#141a29', accent: '#6fb3ff' }

function initSelection() {
  if (!props.lines.length) { selected.value = []; return }
  const start = Math.max(0, Math.min(props.initialIndex, props.lines.length - 1))
  const picks: number[] = []
  for (let i = start; i < props.lines.length && picks.length < 2; i++) {
    if (props.lines[i].text.trim() || props.lines[i].tr?.trim()) picks.push(i)
  }
  selected.value = picks.length ? picks : [start]
}

function toggleLine(idx: number) {
  if (selected.value.includes(idx)) {
    if (selected.value.length === 1) return toast('至少保留 1 句歌词')
    selected.value = selected.value.filter((i) => i !== idx)
  } else {
    if (selected.value.length >= MAX_LINES) return toast(`最多选择 ${MAX_LINES} 句歌词`)
    selected.value = [...selected.value, idx].sort((a, b) => a - b)
  }
}

const pickedLines = computed(() => selected.value.map((i) => props.lines[i]).filter(Boolean))

function formatShareText() {
  const out: string[] = []
  for (const l of pickedLines.value) {
    if (l.text.trim()) out.push(l.text.trim())
    if (l.tr?.trim() && l.tr.trim() !== l.text.trim()) out.push(l.tr.trim())
  }
  out.push('', `—— ${props.track.title}${props.track.artist ? ' · ' + props.track.artist : ''}`, BRAND_FOOTER)
  return out.join('\n')
}

async function loadCoverImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null
  let objUrl = ''
  try {
    if (/^(blob:|data:)/.test(url)) {
      objUrl = url
    } else {
      const cached = await caches.match(url)
      const res = cached && cached.type !== 'opaque' ? cached : await fetch(url, { mode: 'cors' })
      if (!res.ok) return null
      objUrl = URL.createObjectURL(await res.blob())
    }
    return await new Promise((resolve) => {
      const img = new Image()
      img.onload = () => { if (objUrl !== url) URL.revokeObjectURL(objUrl); resolve(img) }
      img.onerror = () => { if (objUrl !== url) URL.revokeObjectURL(objUrl); resolve(null) }
      img.src = objUrl
    })
  } catch {
    if (objUrl && objUrl !== url) URL.revokeObjectURL(objUrl)
    return null
  }
}

function extractPalette(img: HTMLImageElement | null) {
  const cssAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2F7FE0'
  if (!img) return { primary: '#2b395b', secondary: '#121624', accent: cssAccent }
  try {
    const c = document.createElement('canvas')
    c.width = 24; c.height = 24
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0, 24, 24)
    const d = g.getImageData(0, 0, 24, 24).data
    let r = 0, gg = 0, b = 0, n = 0
    for (let i = 0; i < d.length; i += 16) {
      r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++
    }
    r = Math.round((r / n) * 0.62)
    gg = Math.round((gg / n) * 0.62)
    b = Math.round((b / n) * 0.68)
    const r2 = Math.round(r * 0.38), g2 = Math.round(gg * 0.38), b2 = Math.round(b * 0.45)
    return {
      primary: `rgb(${Math.max(24, r)}, ${Math.max(26, gg)}, ${Math.max(38, b)})`,
      secondary: `rgb(${Math.max(12, r2)}, ${Math.max(14, g2)}, ${Math.max(22, b2)})`,
      accent: cssAccent,
    }
  } catch {
    return { primary: '#2b395b', secondary: '#121624', accent: cssAccent }
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (!text) return []
  const chars = [...text]
  const lines: string[] = []
  let cur = ''
  for (const ch of chars) {
    const test = cur + ch
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur)
      cur = ch
    } else {
      cur = test
    }
  }
  if (cur) lines.push(cur)
  return lines
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function renderCard(): HTMLCanvasElement {
  const W = 1080
  const pad = 84
  const innerPad = 68
  const textMaxW = W - (pad + innerPad) * 2
  const fontStack = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans", "Noto Sans CJK SC", sans-serif'

  const measure = document.createElement('canvas').getContext('2d')!
  const blocks: { orig: string[]; tr: string[] }[] = []
  let lyricsH = 0

  for (const l of pickedLines.value) {
    measure.font = `700 50px ${fontStack}`
    const orig = wrapLines(measure, l.text.trim(), textMaxW)
    let tr: string[] = []
    if (l.tr?.trim() && l.tr.trim() !== l.text.trim()) {
      measure.font = `500 34px ${fontStack}`
      tr = wrapLines(measure, l.tr.trim(), textMaxW)
    }
    blocks.push({ orig, tr })
    lyricsH += orig.length * 68 + (tr.length ? 12 + tr.length * 48 : 0) + 46
  }

  const cardTop = 88
  const headerH = 190
  const quoteH = 64
  const footerH = 128
  const cardH = innerPad + headerH + quoteH + Math.max(160, lyricsH) + footerH + innerPad - 20
  const H = cardTop + cardH + 88

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // 1. 封面取色渐变底
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, palette.primary)
  bg.addColorStop(1, palette.secondary)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // 柔和氛围光斑
  const glow = ctx.createRadialGradient(W * 0.82, H * 0.16, 20, W * 0.82, H * 0.16, 520)
  glow.addColorStop(0, 'rgba(255,255,255,0.16)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // 2. 液态玻璃内卡
  roundRect(ctx, pad, cardTop, W - pad * 2, cardH, 48)
  ctx.fillStyle = 'rgba(18, 22, 32, 0.44)'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.stroke()

  // 3. 顶部圆角封面 + 歌名歌手
  const cx = pad + innerPad
  const cy = cardTop + innerPad
  const coverSize = 148
  ctx.save()
  roundRect(ctx, cx, cy, coverSize, coverSize, 26)
  ctx.clip()
  if (loadedCover) {
    ctx.drawImage(loadedCover, cx, cy, coverSize, coverSize)
  } else {
    const ph = ctx.createLinearGradient(cx, cy, cx + coverSize, cy + coverSize)
    ph.addColorStop(0, palette.accent)
    ph.addColorStop(1, palette.primary)
    ctx.fillStyle = ph
    ctx.fillRect(cx, cy, coverSize, coverSize)
    ctx.fillStyle = '#fff'
    ctx.font = `700 64px ${fontStack}`
    ctx.fillText('♪', cx + 46, cy + 98)
  }
  ctx.restore()

  const tx = cx + coverSize + 36
  const titleMaxW = W - pad - innerPad - tx
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 42px ${fontStack}`
  const titleLine = wrapLines(ctx, props.track.title, titleMaxW)[0] || props.track.title
  ctx.fillText(titleLine, tx, cy + 66)

  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = `500 31px ${fontStack}`
  const sub = [props.track.artist, props.track.album].filter(Boolean).join(' · ')
  const subLine = wrapLines(ctx, sub, titleMaxW)[0] || sub
  ctx.fillText(subLine, tx, cy + 116)

  // 分隔细线
  let y = cy + headerH
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  ctx.fillRect(cx, y - 20, textMaxW, 1.5)

  // 引号装饰
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.font = `700 84px Georgia, serif`
  ctx.fillText('“', cx - 8, y + 48)
  y += quoteH

  // 4. 双语歌词正文
  for (const b of blocks) {
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 50px ${fontStack}`
    for (const ln of b.orig) {
      y += 56
      ctx.fillText(ln, cx, y)
      y += 12
    }
    if (b.tr.length) {
      y += 8
      ctx.fillStyle = 'rgba(255,255,255,0.74)'
      ctx.font = `500 34px ${fontStack}`
      for (const ln of b.tr) {
        y += 38
        ctx.fillText(ln, cx, y)
        y += 10
      }
    }
    y += 42
  }

  // 5. 底部品牌角标
  const fy = cardTop + cardH - innerPad - 8
  ctx.beginPath()
  ctx.arc(cx + 12, fy - 11, 10, 0, Math.PI * 2)
  ctx.fillStyle = palette.accent
  ctx.fill()

  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.font = `600 28px ${fontStack}`
  ctx.fillText(BRAND_FOOTER, cx + 36, fy)

  return canvas
}

function refreshPreview() {
  if (!pickedLines.value.length) return
  const canvas = renderCard()
  previewUrl.value = canvas.toDataURL('image/png')
}

async function copyText() {
  try {
    await navigator.clipboard.writeText(formatShareText())
    toast('双语歌词已复制')
  } catch {
    toast('复制失败，请检查浏览器权限')
  }
}

function saveImage() {
  if (!previewUrl.value) refreshPreview()
  const a = document.createElement('a')
  a.href = previewUrl.value
  a.download = `星音电台-${props.track.title}-歌词卡片.png`
  a.click()
  toast('歌词卡片已保存')
}

async function shareCard() {
  const canvas = renderCard()
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) return saveImage()
  const file = new File([blob], `starradio-${props.track.id}.png`, { type: 'image/png' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title: props.track.title, text: formatShareText(), files: [file] })
      return
    }
  } catch {
    return
  }
  saveImage()
}

watch(selected, refreshPreview, { deep: true })

onMounted(async () => {
  initSelection()
  try {
    const f = new File([new Blob(['x'], { type: 'image/png' })], 'a.png', { type: 'image/png' })
    canNativeShare.value = !!navigator.canShare?.({ files: [f] })
  } catch {
    canNativeShare.value = false
  }
  loadedCover = await loadCoverImage(props.track.coverUrl)
  palette = extractPalette(loadedCover)
  refreshPreview()
})
</script>

<template>
  <div class="lsc-mask" @click.self="emit('close')">
    <div class="lsc-modal glass">
      <header class="lsc-head">
        <div>
          <div class="lsc-title">歌词分享卡片</div>
          <div class="lsc-sub">勾选 1–4 句歌词（已选 {{ selected.length }}/{{ MAX_LINES }}）</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('close')"><Icon name="close" :size="20" /></button>
      </header>

      <div class="lsc-body">
        <div class="lsc-preview">
          <img v-if="previewUrl" :src="previewUrl" alt="歌词分享卡片预览" />
        </div>

        <div class="lsc-picker">
          <button
            v-for="(l, i) in lines"
            :key="i"
            class="lsc-line"
            :class="{ on: selected.includes(i) }"
            @click="toggleLine(i)"
          >
            <span class="chk"><Icon v-if="selected.includes(i)" name="check" :size="14" /></span>
            <span class="txt">
              <b>{{ l.text }}</b>
              <small v-if="l.tr">{{ l.tr }}</small>
            </span>
          </button>
        </div>
      </div>

      <footer class="lsc-actions">
        <button class="lsc-btn ghost" @click="copyText"><Icon name="copy" :size="18" />复制文本</button>
        <button class="lsc-btn primary" @click="canNativeShare ? shareCard() : saveImage()">
          <Icon :name="canNativeShare ? 'share' : 'download'" :size="18" />
          {{ canNativeShare ? '生成并分享' : '保存高清卡片' }}
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.lsc-mask {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(0, 0, 0, .62);
  display: grid;
  place-items: center;
  padding: 16px;
}
.lsc-modal {
  width: 100%;
  max-width: 760px;
  max-height: 88dvh;
  background: rgba(24, 26, 34, .92);
  color: #fff;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0,0,0,.6);
}
.lsc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  border-bottom: .5px solid rgba(255,255,255,.14);
}
.lsc-title { font-weight: 700; font-size: 17px; }
.lsc-sub { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 2px; }
.lsc-head .icon-btn { color: #fff; background: rgba(255,255,255,.12); }
.lsc-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  padding: 14px 18px;
  overflow: hidden;
}
.lsc-preview {
  display: grid;
  place-items: center;
  overflow-y: auto;
  background: rgba(0,0,0,.28);
  border-radius: 14px;
  padding: 10px;
}
.lsc-preview img {
  max-width: 100%;
  max-height: 54dvh;
  border-radius: 10px;
  box-shadow: 0 12px 30px rgba(0,0,0,.45);
}
.lsc-picker {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 4px;
}
.lsc-line {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  text-align: left;
  background: rgba(255,255,255,.05);
  color: rgba(255,255,255,.82);
}
.lsc-line.on {
  background: color-mix(in srgb, var(--accent) 28%, rgba(255,255,255,.1));
  color: #fff;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 75%, #fff);
}
.chk {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid rgba(255,255,255,.4);
  display: grid;
  place-items: center;
  flex: none;
  margin-top: 2px;
}
.lsc-line.on .chk { background: var(--accent); border-color: var(--accent); color: #fff; }
.txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.txt b { font-size: 14px; font-weight: 600; }
.txt small { font-size: 12px; color: rgba(255,255,255,.65); }
.lsc-actions {
  display: flex;
  gap: 10px;
  padding: 12px 18px calc(12px + env(safe-area-inset-bottom));
  border-top: .5px solid rgba(255,255,255,.14);
}
.lsc-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px 16px;
  border-radius: 12px;
  font-weight: 600;
  font-size: 15px;
}
.lsc-btn.ghost { background: rgba(255,255,255,.12); color: #fff; }
.lsc-btn.primary { background: var(--accent); color: #fff; }
@media (max-width: 640px) {
  .lsc-body { grid-template-columns: 1fr; overflow-y: auto; }
  .lsc-preview img { max-height: 30dvh; }
  .lsc-picker { overflow-y: visible; }
}
</style>
