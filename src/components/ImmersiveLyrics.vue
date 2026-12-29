<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { usePlayer } from '../stores/player'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { findActiveLyricIndex, fmtTime, formatLyricDisplay, formatOffset, type LyricDisplayMode } from '../lib/lyrics'
import { toast, ui } from '../ui'
import Artwork from './Artwork.vue'
import VinylTurntable from './VinylTurntable.vue'
import LyricShareModal from './LyricShareModal.vue'
import Icon from './Icon.vue'

const p = usePlayer()
const lib = useLibrary()
const settings = useSettings()

const rootEl = ref<HTMLElement>()
const lyricBox = ref<HTMLElement>()
const showOffsetBar = ref(false)
const shareModalOpen = ref(false)
const shareStartIdx = ref(0)
const isFullscreen = ref(false)

const trackOffset = computed(() => settings.getLyricOffset(p.current?.id))
const activeLine = computed(() => findActiveLyricIndex(p.lyrics, p.time, trackOffset.value))
const displayLines = computed(() => p.lyrics.map((l) => formatLyricDisplay(l, settings.lyricMode)))
const hasTranslation = computed(() => p.lyrics.some((l) => l.tr && l.tr.trim() && l.tr.trim() !== l.text.trim()))

const bgStyle = computed(() => {
  const pal = settings.dynamicTheme ? p.coverPalette : null
  return {
    '--cov-p': pal?.primary ?? 'rgb(28, 42, 74)',
    '--cov-s': pal?.secondary ?? 'rgb(12, 16, 28)',
    '--cov-a': pal?.accent ?? settings.currentPalette.accent,
    '--cov-g': pal?.glow ?? 'rgba(90, 169, 255, 0.36)',
  }
})

const lyricFont = computed(() => ({ s: 'clamp(22px, 2.5vw, 30px)', m: 'clamp(26px, 3.1vw, 38px)', l: 'clamp(30px, 3.8vw, 46px)' })[settings.lyricSize])

watch([activeLine, () => ui.immersiveLyrics], async () => {
  if (!ui.immersiveLyrics) return
  await nextTick()
  const el = lyricBox.value?.querySelector<HTMLElement>('.iline.on')
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
})

watch(() => ui.immersiveLyrics, (open) => {
  document.documentElement.style.overflow = open || p.expanded ? 'hidden' : ''
  if (!open && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {})
  }
})

function onFsChange() {
  isFullscreen.value = !!document.fullscreenElement
}
if (typeof document !== 'undefined') {
  document.addEventListener('fullscreenchange', onFsChange)
}
onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.removeEventListener('fullscreenchange', onFsChange)
  if (!p.expanded) document.documentElement.style.overflow = ''
})

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    rootEl.value?.requestFullscreen?.().catch(() => toast('浏览器不支持全屏切换'))
  } else {
    document.exitFullscreen?.().catch(() => {})
  }
}

const MODE_LABELS: Record<LyricDisplayMode, string> = {
  bilingual: '双语',
  original: '原文',
  translation: '译文',
}

function setMode(m: LyricDisplayMode) {
  settings.lyricMode = m
  toast(`歌词显示：${MODE_LABELS[m]}`)
}

function adjustOffset(delta: number) {
  if (!p.current) return
  settings.adjustLyricOffset(p.current.id, delta)
  toast(`歌词偏移：${formatOffset(settings.getLyricOffset(p.current.id))}`)
}

function resetOffset() {
  if (!p.current) return
  settings.resetLyricOffset(p.current.id)
  toast('歌词时间偏移已归零')
}

function openShare(idx?: number) {
  if (!p.current || !p.lyrics.length) return toast('当前歌曲暂无歌词可分享')
  shareStartIdx.value = idx != null ? idx : Math.max(0, activeLine.value)
  shareModalOpen.value = true
}

function onScrub(e: Event) {
  p.seek(Number((e.target as HTMLInputElement).value))
}

function close() {
  ui.immersiveLyrics = false
}
</script>

<template>
  <Transition name="imm">
    <div
      v-if="ui.immersiveLyrics && p.current"
      ref="rootEl"
      class="imm"
      :style="bgStyle"
      role="dialog"
      aria-modal="true"
      :aria-label="`沉浸式歌词：${p.current.title}`"
    >
      <!-- 封面动态取色多球体流光背景 -->
      <div class="imm-bg" aria-hidden="true">
        <div class="imm-cover-blur" :style="{ backgroundImage: p.current.coverUrl ? `url(${p.current.coverUrl})` : undefined }" />
        <div class="orb orb-1" />
        <div class="orb orb-2" />
        <div class="imm-scrim" />
      </div>

      <!-- 顶部工具栏 -->
      <header class="imm-head">
        <div class="imm-brand">
          <span class="imm-dot" />
          <span>沉浸式歌词 · {{ settings.currentSkin.name }}</span>
        </div>
        <div class="imm-tools">
          <div class="lang-seg" role="group" aria-label="歌词语言切换">
            <button :class="{ on: settings.lyricMode === 'original' }" @click="setMode('original')">原</button>
            <button v-if="hasTranslation" :class="{ on: settings.lyricMode === 'bilingual' }" @click="setMode('bilingual')">双</button>
            <button v-if="hasTranslation" :class="{ on: settings.lyricMode === 'translation' }" @click="setMode('translation')">译</button>
          </div>
          <button
            class="tool-btn"
            :class="{ on: showOffsetBar || trackOffset !== 0 }"
            title="歌词时间偏移调节"
            @click="showOffsetBar = !showOffsetBar"
          >
            {{ trackOffset === 0 ? '偏移' : formatOffset(trackOffset) }}
          </button>
          <button class="tool-btn" :class="{ on: p.vinyl }" title="切换封面/黑胶" @click="p.vinyl = !p.vinyl">
            <Icon :name="p.vinyl ? 'vinyl' : 'cover'" :size="16" />
          </button>
          <button v-if="p.lyrics.length" class="tool-btn" aria-label="歌词分享卡片" title="歌词分享卡片" @click="openShare()">
            <Icon name="card" :size="16" />
          </button>
          <button class="tool-btn desk-fs" :aria-label="isFullscreen ? '退出全屏' : '进入全屏'" title="全屏" @click="toggleFullscreen">
            <Icon name="expand" :size="16" />
          </button>
          <button class="tool-btn close-btn" aria-label="退出沉浸歌词" title="关闭 (Esc)" @click="close">
            <Icon name="close" :size="18" />
          </button>
        </div>
      </header>

      <!-- 歌词时间偏移调节浮条 -->
      <Transition name="fade">
        <div v-if="showOffsetBar" class="offset-bar" role="region" aria-label="歌词时间偏移调节">
          <span class="ob-label">歌词时间偏移</span>
          <button class="ob-btn" @click="adjustOffset(-0.5)">-0.5s</button>
          <button class="ob-btn" @click="adjustOffset(-0.1)">-0.1s</button>
          <button class="ob-val" title="点击归零" @click="resetOffset">{{ formatOffset(trackOffset) }}</button>
          <button class="ob-btn" @click="adjustOffset(0.1)">+0.1s</button>
          <button class="ob-btn" @click="adjustOffset(0.5)">+0.5s</button>
        </div>
      </Transition>

      <!-- 主舞台：桌面双栏，移动单栏 -->
      <div class="imm-stage">
        <section class="imm-left">
          <div class="art-wrap">
            <VinylTurntable v-if="p.vinyl" :cover-url="p.current.coverUrl" :playing="p.playing" />
            <Artwork v-else :src="p.current.coverUrl" class="imm-art" :class="{ paused: !p.playing }" :radius="16" />
          </div>
          <div class="imm-meta">
            <div class="imm-title-row">
              <h1>{{ p.current.title }}</h1>
              <button class="icon-btn fav" :class="{ on: lib.isFav(p.current.id) }" aria-label="喜爱" @click="lib.toggleFav(p.current.id)">
                <Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" :size="21" />
              </button>
            </div>
            <p class="imm-sub">{{ p.current.artist }}<template v-if="p.current.album"> · {{ p.current.album }}</template></p>
          </div>
          <div class="imm-scrub">
            <input
              type="range"
              min="0"
              :max="p.duration || 0"
              step="0.1"
              :value="p.time"
              aria-label="播放进度"
              :style="{ '--pct': (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }"
              @input="onScrub"
            />
            <div class="imm-times"><span>{{ fmtTime(p.time) }}</span><span>-{{ fmtTime(p.duration - p.time) }}</span></div>
          </div>
          <div class="imm-controls">
            <button class="icon-btn sm" :class="{ active: p.shuffle }" aria-label="随机播放" @click="p.toggleShuffle()"><Icon name="shuffle" :size="20" /></button>
            <button class="icon-btn" aria-label="上一首" @click="p.prev()"><Icon name="prev" :size="32" /></button>
            <button class="icon-btn play-btn" aria-label="播放或暂停" @click="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="34" /></button>
            <button class="icon-btn" aria-label="下一首" @click="p.next()"><Icon name="next" :size="32" /></button>
            <button class="icon-btn sm" :class="{ active: p.repeat !== 'off' }" aria-label="循环模式" @click="p.cycleRepeat()">
              <Icon name="repeat" :size="20" /><sup v-if="p.repeat === 'one'" class="rep1">1</sup>
            </button>
          </div>
        </section>

        <section ref="lyricBox" class="imm-lyrics" :style="{ fontSize: lyricFont }" aria-label="同步歌词舞台">
          <div v-if="!p.lyrics.length" class="imm-empty">
            <p>纯音乐 / 暂无歌词</p>
            <small>请静静欣赏来自艾耶尔大陆的旋律</small>
          </div>
          <template v-else>
            <div style="height: 22%" />
            <button
              v-for="(line, i) in displayLines"
              :key="i"
              class="iline"
              :class="{ on: i === activeLine, past: i < activeLine }"
              @click="p.seek(Math.max(0, p.lyrics[i].time - trackOffset))"
              @contextmenu.prevent="openShare(i)"
            >
              <span class="ipri">{{ line.primary }}</span>
              <span v-if="line.secondary" class="isec">{{ line.secondary }}</span>
            </button>
            <div style="height: 45%" />
          </template>
        </section>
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
.imm {
  position: fixed;
  inset: 0;
  z-index: 70;
  color: #fff;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--cov-s);
  transition: background .9s ease;
}
.imm-bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.imm-cover-blur {
  position: absolute;
  inset: -18%;
  background-size: cover;
  background-position: center;
  filter: blur(80px) saturate(1.7) brightness(.6);
  transform: scale(1.2);
  opacity: .72;
  transition: background-image .8s ease;
}
.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(90px);
  transition: background .9s ease;
}
.orb-1 {
  width: 55vmax;
  height: 55vmax;
  top: -15%;
  left: -10%;
  background: radial-gradient(circle, var(--cov-g), transparent 68%);
  animation: orbFloat 18s ease-in-out infinite alternate;
}
.orb-2 {
  width: 50vmax;
  height: 50vmax;
  right: -12%;
  bottom: -18%;
  background: radial-gradient(circle, var(--cov-p), transparent 70%);
  animation: orbFloat 22s ease-in-out infinite alternate-reverse;
}
@keyframes orbFloat {
  from { transform: translate(0, 0) scale(1); }
  to { transform: translate(6%, 8%) scale(1.15); }
}
.imm-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 10, 18, .42) 0%, rgba(8, 10, 18, .28) 50%, rgba(8, 10, 18, .55) 100%);
}
.imm-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: calc(env(safe-area-inset-top) + 14px) 24px 10px;
}
.imm-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, .82);
}
.imm-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--cov-a);
  box-shadow: 0 0 12px var(--cov-a);
}
.imm-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.lang-seg {
  display: inline-flex;
  background: rgba(255, 255, 255, .12);
  border-radius: 999px;
  padding: 2px;
  backdrop-filter: blur(12px);
}
.lang-seg button {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: rgba(255, 255, 255, .74);
}
.lang-seg button.on { background: rgba(255, 255, 255, .94); color: #111; }
.tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 32px;
  padding: 0 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .14);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  backdrop-filter: blur(12px);
}
.tool-btn.on { background: rgba(255, 255, 255, .92); color: #111; }
.tool-btn:hover { background: rgba(255, 255, 255, .24); }
.tool-btn.on:hover { background: #fff; }
.offset-bar {
  position: relative;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  margin-bottom: 6px;
  border-radius: 999px;
  background: rgba(16, 18, 28, .66);
  border: 1px solid rgba(255, 255, 255, .18);
  backdrop-filter: blur(16px);
  font-size: 12px;
}
.ob-label { color: rgba(255, 255, 255, .7); margin-right: 4px; }
.ob-btn { padding: 4px 8px; border-radius: 7px; background: rgba(255, 255, 255, .14); color: #fff; font-weight: 600; }
.ob-val { min-width: 54px; padding: 4px 8px; border-radius: 7px; background: var(--cov-a); color: #10131c; font-weight: 700; font-variant-numeric: tabular-nums; }
.imm-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  max-width: 1320px;
  width: 100%;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(280px, 38%) 1fr;
  gap: 48px;
  padding: 12px 40px calc(env(safe-area-inset-bottom) + 28px);
  align-items: center;
}
.imm-left { display: flex; flex-direction: column; gap: 16px; max-width: 420px; width: 100%; margin: 0 auto; }
.art-wrap { width: 100%; max-width: 360px; margin: 0 auto; }
.imm-art { width: 100%; box-shadow: 0 24px 64px rgba(0, 0, 0, .55); transition: transform .45s cubic-bezier(.3, 1.4, .5, 1); }
.imm-art.paused { transform: scale(.88); }
.imm-title-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.imm-title-row h1 { margin: 0; font-size: 24px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.imm-sub { margin: 4px 0 0; font-size: 15px; color: rgba(255, 255, 255, .74); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fav { color: rgba(255, 255, 255, .82); }
.fav.on { color: #ff375f; }
.imm-scrub input[type=range] {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: linear-gradient(90deg, #fff var(--pct), rgba(255, 255, 255, .28) var(--pct));
  cursor: pointer;
}
.imm-scrub input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 0; height: 0; }
.imm-scrub input[type=range]::-moz-range-thumb { width: 0; height: 0; border: 0; }
.imm-times { display: flex; justify-content: space-between; font-size: 12px; color: rgba(255, 255, 255, .7); margin-top: 5px; font-variant-numeric: tabular-nums; }
.imm-controls { display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
.imm-controls .icon-btn { color: #fff; position: relative; }
.imm-controls .icon-btn.sm { color: rgba(255, 255, 255, .62); }
.imm-controls .icon-btn.sm.active { color: #fff; background: rgba(255, 255, 255, .18); }
.play-btn { width: 58px; height: 58px; background: rgba(255, 255, 255, .18); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.rep1 { position: absolute; top: 2px; right: 2px; font-size: 9px; font-weight: 700; }

.imm-lyrics {
  height: 100%;
  overflow-y: auto;
  padding: 0 8px;
  mask-image: linear-gradient(transparent, #000 12%, #000 78%, transparent);
  scrollbar-width: none;
}
.imm-lyrics::-webkit-scrollbar { display: none; }
.iline {
  display: block;
  width: 100%;
  text-align: left;
  padding: 14px 12px;
  border-radius: 14px;
  color: rgba(255, 255, 255, .36);
  font-weight: 700;
  line-height: 1.28;
  filter: blur(1px);
  transform-origin: left center;
  transition: color .32s ease, filter .32s ease, transform .36s cubic-bezier(.22, 1, .36, 1), background .2s ease;
}
.iline:hover { color: rgba(255, 255, 255, .75); filter: none; background: rgba(255, 255, 255, .06); }
.iline.on {
  color: #ffffff;
  filter: none;
  transform: scale(1.04);
  text-shadow: 0 4px 28px var(--cov-g);
}
.iline.past { color: rgba(255, 255, 255, .28); }
.ipri { display: block; }
.isec { display: block; font-size: .58em; font-weight: 600; margin-top: 6px; opacity: .82; }
.imm-empty { height: 100%; display: grid; place-content: center; text-align: center; color: rgba(255, 255, 255, .78); }
.imm-empty p { margin: 0 0 8px; font-size: 24px; font-weight: 700; }
.imm-empty small { font-size: 14px; opacity: .7; }

.imm-enter-active, .imm-leave-active { transition: opacity .32s ease, transform .36s cubic-bezier(.2, .9, .25, 1); }
.imm-enter-from, .imm-leave-to { opacity: 0; transform: scale(1.03); }

@media (max-width: 900px) {
  .desk-fs { display: none; }
  .imm-head { padding: calc(env(safe-area-inset-top) + 10px) 16px 8px; }
  .imm-brand span:last-child { display: none; }
  .imm-stage {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr auto;
    gap: 12px;
    padding: 4px 20px calc(env(safe-area-inset-bottom) + 16px);
  }
  .imm-lyrics { order: 1; }
  .imm-left { order: 2; gap: 8px; max-width: 520px; }
  .art-wrap { display: none; }
  .imm-title-row h1 { font-size: 18px; }
  .imm-sub { font-size: 13px; }
  .play-btn { width: 48px; height: 48px; }
}
</style>
