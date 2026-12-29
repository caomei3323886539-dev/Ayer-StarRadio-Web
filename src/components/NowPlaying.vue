<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayer } from '../stores/player'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { findActiveLyricIndex, fmtTime, formatLyricDisplay, formatOffset, type LyricDisplayMode } from '../lib/lyrics'
import { PRESETS } from '../lib/effects'
import { trackMenu } from '../actions'
import { openSheet, toast, ui } from '../ui'
import Artwork from './Artwork.vue'
import VinylTurntable from './VinylTurntable.vue'
import LyricShareModal from './LyricShareModal.vue'
import Icon from './Icon.vue'

const router = useRouter()
const p = usePlayer()
const lib = useLibrary()
const settings = useSettings()
const panel = ref<'art' | 'lyrics' | 'queue'>('art')
const lyricBox = ref<HTMLElement>()
const scrubbing = ref<number | null>(null)
const shareModalOpen = ref(false)
const shareStartIdx = ref(0)
const showOffset = ref(false)

const shown = computed(() => scrubbing.value ?? p.time)
const trackOffset = computed(() => settings.getLyricOffset(p.current?.id))
const activeLine = computed(() => findActiveLyricIndex(p.lyrics, p.time, trackOffset.value))
const displayLines = computed(() => p.lyrics.map((l) => formatLyricDisplay(l, settings.lyricMode)))
const hasTranslation = computed(() => p.lyrics.some((l) => l.tr && l.tr.trim() && l.tr.trim() !== l.text.trim()))
const npPaletteStyle = computed(() => {
  const pal = settings.dynamicTheme ? p.coverPalette : null
  return {
    '--np-p': pal?.primary ?? 'rgb(28, 36, 56)',
    '--np-s': pal?.secondary ?? 'rgb(14, 17, 26)',
    '--np-g': pal?.glow ?? 'rgba(90, 169, 255, 0.3)',
  }
})
watch([activeLine, panel], async () => {
  if (panel.value !== 'lyrics') return
  await nextTick()
  const el = lyricBox.value?.querySelector<HTMLElement>('.line.on')
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
})

function onScrub(e: Event) { scrubbing.value = Number((e.target as HTMLInputElement).value) }
function endScrub() { if (scrubbing.value != null) p.seek(scrubbing.value); scrubbing.value = null }

// 下滑关闭
let y0 = 0
const dragY = ref(0)
function ts(e: TouchEvent) { y0 = e.touches[0].clientY }
function tm(e: TouchEvent) { const d = e.touches[0].clientY - y0; if (d > 0 && panel.value === 'art') dragY.value = d }
function te() { if (dragY.value > 120) p.expanded = false; dragY.value = 0 }

function fxAndSpeedSheet() {
  openSheet({
    title: '音效与倍速',
    actions: [
      ...PRESETS.map((pr) => ({
        label: `音效 · ${pr.name}${p.preset === pr.id ? '  ✓' : ''}`,
        icon: 'sliders',
        run: () => { p.preset = pr.id; toast(`音效：${pr.name}`) },
      })),
      ...[0.75, 1, 1.25, 1.5, 2].map((r) => ({
        label: `倍速 · ${r}x${p.rate === r ? '  ✓' : ''}`,
        run: () => { p.rate = r; toast(`倍速：${r}x`) },
      })),
    ],
  })
}
function sleepSheet() {
  const opts: [string, number | null][] = [['15 分钟', 15], ['30 分钟', 30], ['60 分钟', 60], ['播完当前歌曲', -1], ['关闭定时', null]]
  openSheet({ title: '睡眠定时', actions: opts.map(([l, m]) => ({ label: l, run: () => { p.setSleep(m); toast(m ? `已设置：${l}` : '已关闭定时') } })) })
}
function openLyricShare(idx?: number) {
  if (!p.lyrics.length) return toast('当前歌曲暂无歌词可分享')
  shareStartIdx.value = idx != null ? idx : Math.max(0, activeLine.value)
  shareModalOpen.value = true
}
function cycleLyricSize() {
  const order: ('s' | 'm' | 'l')[] = ['s', 'm', 'l']
  const names = { s: '小', m: '标准', l: '大' }
  settings.lyricSize = order[(order.indexOf(settings.lyricSize) + 1) % order.length]
  toast(`歌词字号：${names[settings.lyricSize]}`)
}
function cycleLang() {
  const next = settings.cycleLyricMode()
  const labels: Record<LyricDisplayMode, string> = { bilingual: '双语', original: '仅原文', translation: '仅译文' }
  toast(`歌词模式：${labels[next]}`)
}
function openImmersive() {
  p.expanded = false
  ui.immersiveLyrics = true
}
function goArtist(name: string) {
  p.expanded = false
  router.push({ name: 'artist', params: { name } })
}

// 歌词长按触发分享卡片
let pressTimer: number | undefined
function onLineTouchStart(i: number) {
  clearTimeout(pressTimer)
  pressTimer = window.setTimeout(() => openLyricShare(i), 520)
}
function onLineTouchEnd() { clearTimeout(pressTimer) }

watch(() => p.expanded, (v) => document.documentElement.style.overflow = v || ui.immersiveLyrics ? 'hidden' : '')
const lyricFont = computed(() => ({ s: '22px', m: '28px', l: '34px' })[settings.lyricSize])
const currentPresetName = computed(() => PRESETS.find((x) => x.id === p.preset)?.name ?? '原声')
const langShort = computed(() => ({ bilingual: '双', original: '原', translation: '译' })[settings.lyricMode])
</script>

<template>
  <Transition name="np">
    <div v-if="p.expanded && p.current" class="np" role="dialog" aria-modal="true" :aria-label="`正在播放：${p.current.title}`" :style="[npPaletteStyle, { transform: dragY ? `translateY(${dragY}px)` : undefined }]" @touchstart="ts" @touchmove="tm" @touchend="te">
      <div class="np-bg" :style="{ backgroundImage: p.current.coverUrl ? `url(${p.current.coverUrl})` : undefined }" />
      <div class="np-inner">
        <div class="np-top">
          <button class="grabber" aria-label="收起" @click="p.expanded = false"><span /></button>
          <div v-if="panel === 'art'" class="view-switch">
            <button :class="{ on: !p.vinyl }" @click="p.vinyl = false">封面</button>
            <button :class="{ on: p.vinyl }" @click="p.vinyl = true">黑胶</button>
          </div>
        </div>

        <div class="stage" :class="panel">
          <template v-if="panel === 'art'">
            <VinylTurntable v-if="p.vinyl" :cover-url="p.current.coverUrl" :playing="p.playing" />
            <Artwork v-else :src="p.current.coverUrl" class="big-art" :class="{ paused: !p.playing }" :radius="12" />
          </template>
          <template v-else>
            <div class="compact">
              <Artwork :src="p.current.coverUrl" style="width: 52px" :radius="6" />
              <div class="cm">
                <div class="ct">{{ p.current.title }}</div>
                <button class="ca link-artist" @click="goArtist(p.current.artist)">{{ p.current.artist }}</button>
              </div>
              <template v-if="panel === 'lyrics'">
                <button v-if="hasTranslation" class="pill" title="切换双语/原文/译文" @click="cycleLang">{{ langShort }}</button>
                <button class="pill" :class="{ on: showOffset || trackOffset !== 0 }" title="调节歌词时间偏移" @click="showOffset = !showOffset">
                  {{ trackOffset === 0 ? '±' : formatOffset(trackOffset) }}
                </button>
                <button class="pill" title="切换歌词字号" @click="cycleLyricSize">Aa</button>
                <button v-if="p.lyrics.length" class="pill" aria-label="歌词分享卡片" title="生成歌词分享卡片" @click="openLyricShare()">
                  <Icon name="card" :size="17" />
                </button>
                <button class="pill" aria-label="沉浸式歌词模式" title="进入沉浸式歌词模式" @click="openImmersive">
                  <Icon name="expand" :size="16" />
                </button>
              </template>
              <button class="icon-btn" style="color:#fff" @click="lib.toggleFav(p.current.id)">
                <Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" />
              </button>
            </div>

            <div v-if="panel === 'lyrics' && showOffset" class="np-offset">
              <button @click="settings.adjustLyricOffset(p.current.id, -0.5)">-0.5s</button>
              <button @click="settings.adjustLyricOffset(p.current.id, -0.1)">-0.1s</button>
              <button class="val" title="点击归零" @click="settings.resetLyricOffset(p.current.id)">{{ formatOffset(trackOffset) }}</button>
              <button @click="settings.adjustLyricOffset(p.current.id, 0.1)">+0.1s</button>
              <button @click="settings.adjustLyricOffset(p.current.id, 0.5)">+0.5s</button>
            </div>

            <div v-if="panel === 'lyrics'" ref="lyricBox" class="lyrics" :style="{ fontSize: lyricFont }">
              <p v-if="!p.lyrics.length" class="nolyric">暂无歌词，请欣赏音乐</p>
              <div
                v-for="(line, i) in displayLines"
                :key="i"
                class="line"
                :class="{ on: i === activeLine, past: i < activeLine }"
                @click="p.seek(Math.max(0, p.lyrics[i].time - trackOffset))"
                @contextmenu.prevent="openLyricShare(i)"
                @touchstart.passive="onLineTouchStart(i)"
                @touchend="onLineTouchEnd"
                @touchmove="onLineTouchEnd"
              >
                <div>{{ line.primary }}</div>
                <div v-if="line.secondary" class="tr">{{ line.secondary }}</div>
              </div>
              <div style="height: 40%" />
            </div>

            <div v-else class="queue">
              <div class="qhead">
                <b>待播清单 ({{ p.upNextEntries.length }})</b>
                <span>
                  <button class="pill" :class="{ on: p.shuffle }" aria-label="随机播放" @click="p.toggleShuffle()"><Icon name="shuffle" :size="18" /></button>
                  <button class="pill" :class="{ on: p.repeat !== 'off' }" aria-label="循环模式" @click="p.cycleRepeat()"><Icon name="repeat" :size="18" /><sup v-if="p.repeat === 'one'">1</sup></button>
                </span>
              </div>
              <div v-for="entry in p.upNextEntries" :key="entry.queueIndex" class="qrow" @click="p.jumpToQueueIndex(entry.queueIndex)">
                <Artwork :src="entry.track.coverUrl" style="width: 40px" :radius="4" />
                <div class="cm"><div class="ct">{{ entry.track.title }}</div><div class="ca">{{ entry.track.artist }}</div></div>
                <button class="icon-btn qdel" aria-label="从待播清单移除" @click.stop="p.removeFromQueue(entry.queueIndex)"><Icon name="close" :size="16" /></button>
              </div>
              <p v-if="!p.upNextEntries.length" class="nolyric" style="font-size: 15px">队列已到末尾</p>
            </div>
          </template>
        </div>

        <div v-if="p.playError" class="err-bar" role="alert">
          <span>{{ p.playError }}</span>
          <button class="err-retry" @click="p.retry()">重试</button>
        </div>

        <div v-if="panel === 'art'" class="info">
          <div class="cm">
            <div class="title">
              {{ p.current.title }}
              <span v-if="lib.isOffline(p.current.id)" class="offline-tag" title="已离线缓存">离线</span>
            </div>
            <button class="artist link-artist" @click="goArtist(p.current.artist)">{{ p.current.artist }}</button>
          </div>
          <button class="circle" aria-label="喜爱" @click="lib.toggleFav(p.current.id)"><Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" :size="19" /></button>
          <button class="circle" aria-label="更多操作" @click="trackMenu(p.current)"><Icon name="more" :size="19" /></button>
        </div>

        <div class="scrub">
          <input type="range" min="0" :max="p.duration || 0" step="0.1" :value="shown" :style="{ '--pct': (p.duration ? (shown / p.duration) * 100 : 0) + '%' }" @input="onScrub" @change="endScrub" />
          <div class="times">
            <span>{{ fmtTime(shown) }}</span>
            <span v-if="p.buffering" class="fx-badge">缓冲中…</span>
            <span v-else-if="p.preset !== 'standard'" class="fx-badge">{{ currentPresetName }}</span>
            <span>-{{ fmtTime(p.duration - shown) }}</span>
          </div>
        </div>

        <div class="controls">
          <button class="icon-btn" aria-label="上一首" @click="p.prev()"><Icon name="prev" :size="40" /></button>
          <button class="icon-btn" aria-label="播放/暂停" @click="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="56" /></button>
          <button class="icon-btn" aria-label="下一首" @click="p.next()"><Icon name="next" :size="40" /></button>
        </div>

        <div class="volume">
          <Icon name="volLow" :size="16" />
          <input type="range" min="0" max="1" step="0.01" v-model.number="p.volume" :style="{ '--pct': p.volume * 100 + '%' }" />
          <Icon name="volHigh" :size="16" />
        </div>

        <div class="bottom">
          <button class="icon-btn" :class="{ on: panel === 'lyrics' }" aria-label="歌词" @click="panel = panel === 'lyrics' ? 'art' : 'lyrics'"><Icon name="lyrics" /></button>
          <button class="icon-btn" :class="{ on: p.vinyl && panel === 'art' }" aria-label="封面/黑胶切换" @click="panel = 'art'; p.vinyl = !p.vinyl"><Icon name="vinyl" /></button>
          <button class="icon-btn txt" :class="{ on: p.preset !== 'standard' || p.rate !== 1 }" aria-label="音效与倍速" @click="fxAndSpeedSheet">
            <Icon name="sliders" :size="18" /><span>{{ p.rate }}x</span>
          </button>
          <button class="icon-btn" :class="{ on: p.sleepAt || p.sleepEndOfTrack }" aria-label="睡眠定时" @click="sleepSheet"><Icon name="moon" /></button>
          <button class="icon-btn" :class="{ on: panel === 'queue' }" aria-label="队列" @click="panel = panel === 'queue' ? 'art' : 'queue'"><Icon name="queue" /></button>
        </div>
      </div>

      <LyricShareModal
        v-if="shareModalOpen && p.current"
        :track="p.current"
        :lines="p.lyrics"
        :initial-index="shareStartIdx"
        @close="shareModalOpen = false"
      />
    </div>
  </Transition>
</template>

<style scoped>
.np { position: fixed; inset: 0; z-index: 60; color: #fff; overflow: hidden; background: linear-gradient(155deg, var(--np-p), var(--np-s)); transition: background .9s ease; }
.np-bg { position: absolute; inset: -20%; background-size: cover; background-position: center; filter: blur(64px) saturate(1.6) brightness(.72); transform: scale(1.2); opacity: .78; animation: drift 30s ease-in-out infinite alternate; }
.np-bg::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 20% 20%, var(--np-g), transparent 55%), rgba(0, 0, 0, .28); }
.np-offset { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 0 8px; }
.np-offset button { padding: 4px 9px; border-radius: 7px; background: rgba(255, 255, 255, .15); color: #fff; font-size: 12px; font-weight: 600; }
.np-offset button.val { background: rgba(255, 255, 255, .92); color: #111; min-width: 52px; font-variant-numeric: tabular-nums; }
@keyframes drift { to { transform: scale(1.4) rotate(8deg); } }
.np-inner { position: relative; height: 100%; max-width: 540px; margin: 0 auto; display: flex; flex-direction: column; padding: calc(env(safe-area-inset-top) + 6px) 28px calc(env(safe-area-inset-bottom) + 16px); }
.np-top { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.grabber { padding: 8px 30px; } .grabber span { display: block; width: 38px; height: 5px; border-radius: 3px; background: #fff7; }
.view-switch { display: inline-flex; background: rgba(255,255,255,.14); border-radius: 999px; padding: 2px; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.view-switch button { padding: 4px 14px; border-radius: 999px; font-size: 12px; font-weight: 600; color: rgba(255,255,255,.75); transition: background .2s, color .2s; }
.view-switch button.on { background: rgba(255,255,255,.92); color: #111; }
.stage { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.big-art { width: 100%; max-width: 370px; margin: 0 auto; box-shadow: 0 20px 50px #0007; transition: transform .45s cubic-bezier(.3,1.4,.5,1); }
.big-art.paused { transform: scale(.82); box-shadow: 0 8px 24px #0005; }
.stage.lyrics, .stage.queue { justify-content: flex-start; }
.compact { display: flex; align-items: center; gap: 10px; padding: 10px 0; }
.cm { flex: 1; min-width: 0; }
.ct, .ca, .title, .artist { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ct { font-weight: 600; color: #fff; } .ca { color: #fffa; font-size: 14px; }
.link-artist { display: block; max-width: 100%; text-align: left; }
.link-artist:hover { text-decoration: underline; }
.lyrics { flex: 1; overflow-y: auto; font-weight: 700; line-height: 1.25; padding-top: 20px; mask-image: linear-gradient(transparent, #000 8%, #000 80%, transparent); scrollbar-width: none; }
.line { padding: 10px 0; color: #fff5; transition: color .3s, transform .3s; transform-origin: left; cursor: pointer; filter: blur(.5px); }
.line.on { color: #fff; filter: none; }
.line.past { color: #fff4; }
.tr { font-size: .62em; margin-top: 4px; font-weight: 600; }
.nolyric { color: #fff8; text-align: center; margin-top: 30%; font-size: 18px; }
.queue { flex: 1; overflow-y: auto; scrollbar-width: none; }
.qhead { display: flex; justify-content: space-between; align-items: center; margin: 8px 0; }
.qrow { display: flex; align-items: center; gap: 12px; padding: 8px 0; cursor: pointer; }
.qdel { color: #fff8; }
.qdel:hover { color: #fff; }
.err-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; padding: 8px 12px; border-radius: 10px; background: rgba(255, 59, 48, .26); border: 1px solid rgba(255, 105, 97, .5); font-size: 13px; }
.err-retry { padding: 4px 10px; border-radius: 7px; background: #fff; color: #c92a2a; font-weight: 700; white-space: nowrap; }
.pill { padding: 6px 10px; border-radius: 8px; background: #fff2; color: #fff; font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; position: relative; }
.pill + .pill { margin-left: 6px; }
.pill.on { background: #fffd; color: #000; }
.pill sup { position: absolute; font-size: 9px; right: 4px; top: 2px; }
.info { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
.title { font-size: 21px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.offline-tag { font-size: 10px; padding: 2px 6px; border-radius: 5px; background: rgba(255,255,255,.22); font-weight: 600; flex: none; }
.artist { font-size: 18px; color: #fffa; }
.circle { width: 32px; height: 32px; border-radius: 50%; background: #fff3; color: #fff; display: grid; place-items: center; flex: none; }
.scrub { margin-top: 16px; }
.times { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #fff9; margin-top: 4px; font-variant-numeric: tabular-nums; }
.fx-badge { font-size: 11px; padding: 1px 8px; border-radius: 6px; background: rgba(255,255,255,.18); color: #fffd; }
input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 7px; border-radius: 4px; background: linear-gradient(90deg, #fffd var(--pct), #fff4 var(--pct)); transition: height .2s; }
input[type=range]:active { height: 11px; }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 0; height: 0; }
input[type=range]::-moz-range-thumb { width: 0; height: 0; border: 0; }
.controls { display: flex; justify-content: space-around; align-items: center; margin: 16px 0; color: #fff; }
.controls .icon-btn { color: #fff; }
.volume { display: flex; gap: 10px; align-items: center; color: #fffa; }
.bottom { display: flex; justify-content: space-between; align-items: center; margin-top: 20px; }
.bottom .icon-btn { color: #fffa; border-radius: 8px; padding: 6px 10px; display: inline-flex; align-items: center; gap: 4px; }
.bottom .on { background: #fff3; color: #fff; }
.txt { font-weight: 700; font-size: 13px; }
.np-enter-active, .np-leave-active { transition: transform .45s cubic-bezier(.2,.9,.25,1); }
.np-enter-from, .np-leave-to { transform: translateY(100%); }

/* 手机横屏 / 矮屏双栏自适应布局：左封面/黑胶，右控制或歌词队列 */
@media (max-height: 560px) and (orientation: landscape) {
  .np-inner {
    max-width: 920px;
    display: grid;
    grid-template-columns: minmax(210px, 42%) 1fr;
    grid-template-rows: auto auto auto auto auto auto;
    column-gap: 28px;
    align-items: center;
    padding: 8px max(24px, env(safe-area-inset-right)) 10px max(24px, env(safe-area-inset-left));
  }
  .np-top { grid-column: 1 / -1; flex-direction: row; justify-content: space-between; }
  .stage { grid-column: 1; grid-row: 2 / 7; height: 100%; justify-content: center; }
  .stage.lyrics, .stage.queue { grid-column: 1 / -1; grid-row: 2 / 6; }
  .big-art { max-width: 240px; }
  .err-bar { grid-column: 2; margin-top: 0; }
  .info { grid-column: 2; margin-top: 0; }
  .scrub { grid-column: 2; margin-top: 6px; }
  .controls { grid-column: 2; margin: 6px 0; }
  .volume { grid-column: 2; }
  .bottom { grid-column: 2; margin-top: 6px; }
}
</style>
