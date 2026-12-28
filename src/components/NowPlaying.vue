<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { usePlayer } from '../stores/player'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { fmtTime } from '../lib/lyrics'
import { trackMenu } from '../actions'
import { openSheet, toast } from '../ui'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const p = usePlayer()
const lib = useLibrary()
const settings = useSettings()
const panel = ref<'art' | 'lyrics' | 'queue'>('art')
const lyricBox = ref<HTMLElement>()
const scrubbing = ref<number | null>(null)

const shown = computed(() => scrubbing.value ?? p.time)
const activeLine = computed(() => {
  const t = p.time + 0.25 // 视觉提前量，与 Android 端一致
  let i = -1
  for (let k = 0; k < p.lyrics.length; k++) { if (p.lyrics[k].time <= t) i = k; else break }
  return i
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

function speedSheet() {
  openSheet({ title: '播放倍速', actions: [0.75, 1, 1.25, 1.5, 2].map((r) => ({ label: `${r}x${p.rate === r ? '  ✓' : ''}`, run: () => (p.rate = r) })) })
}
function sleepSheet() {
  const opts: [string, number | null][] = [['15 分钟', 15], ['30 分钟', 30], ['60 分钟', 60], ['播完当前歌曲', -1], ['关闭定时', null]]
  openSheet({ title: '睡眠定时', actions: opts.map(([l, m]) => ({ label: l, run: () => { p.setSleep(m); toast(m ? `已设置：${l}` : '已关闭定时') } })) })
}
watch(() => p.expanded, (v) => document.documentElement.style.overflow = v ? 'hidden' : '')
const lyricFont = computed(() => ({ s: '22px', m: '28px', l: '34px' })[settings.lyricSize])
</script>

<template>
  <Transition name="np">
    <div v-if="p.expanded && p.current" class="np" :style="{ transform: dragY ? `translateY(${dragY}px)` : undefined }" @touchstart="ts" @touchmove="tm" @touchend="te">
      <div class="np-bg" :style="{ backgroundImage: p.current.coverUrl ? `url(${p.current.coverUrl})` : undefined }" />
      <div class="np-inner">
        <button class="grabber" aria-label="收起" @click="p.expanded = false"><span /></button>

        <div class="stage" :class="panel">
          <template v-if="panel === 'art'">
            <Artwork :src="p.current.coverUrl" class="big-art" :class="{ paused: !p.playing }" :radius="10" />
          </template>
          <template v-else>
            <div class="compact">
              <Artwork :src="p.current.coverUrl" style="width: 64px" :radius="6" />
              <div class="cm"><div class="ct">{{ p.current.title }}</div><div class="ca">{{ p.current.artist }}</div></div>
              <button class="icon-btn" @click="lib.toggleFav(p.current.id)"><Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" /></button>
            </div>
            <div v-if="panel === 'lyrics'" ref="lyricBox" class="lyrics" :style="{ fontSize: lyricFont }">
              <p v-if="!p.lyrics.length" class="nolyric">暂无歌词，请欣赏音乐</p>
              <div v-for="(l, i) in p.lyrics" :key="i" class="line" :class="{ on: i === activeLine, past: i < activeLine }" @click="p.seek(l.time)">
                <div>{{ l.text }}</div><div v-if="l.tr" class="tr">{{ l.tr }}</div>
              </div>
              <div style="height: 40%" />
            </div>
            <div v-else class="queue">
              <div class="qhead"><b>待播清单</b>
                <span><button class="pill" :class="{ on: p.shuffle }" @click="p.toggleShuffle()"><Icon name="shuffle" :size="18" /></button>
                <button class="pill" :class="{ on: p.repeat !== 'off' }" @click="p.cycleRepeat()"><Icon name="repeat" :size="18" /><sup v-if="p.repeat === 'one'">1</sup></button></span>
              </div>
              <div v-for="(t, i) in p.upNext" :key="t.id + i" class="qrow" @click="p.jumpTo(t)">
                <Artwork :src="t.coverUrl" style="width: 40px" :radius="4" />
                <div class="cm"><div class="ct">{{ t.title }}</div><div class="ca">{{ t.artist }}</div></div>
              </div>
              <p v-if="!p.upNext.length" class="nolyric" style="font-size: 15px">队列已到末尾</p>
            </div>
          </template>
        </div>

        <div v-if="panel === 'art'" class="info">
          <div class="cm"><div class="title">{{ p.current.title }}</div><div class="artist">{{ p.current.artist }}</div></div>
          <button class="circle" @click="lib.toggleFav(p.current.id)"><Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" :size="20" /></button>
          <button class="circle" @click="trackMenu(p.current)"><Icon name="more" :size="20" /></button>
        </div>

        <div class="scrub">
          <input type="range" min="0" :max="p.duration || 0" step="0.1" :value="shown" :style="{ '--pct': (p.duration ? (shown / p.duration) * 100 : 0) + '%' }" @input="onScrub" @change="endScrub" />
          <div class="times"><span>{{ fmtTime(shown) }}</span><span>-{{ fmtTime(p.duration - shown) }}</span></div>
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
          <button class="icon-btn txt" @click="speedSheet">{{ p.rate }}x</button>
          <button class="icon-btn" :class="{ on: p.sleepAt || p.sleepEndOfTrack }" aria-label="睡眠定时" @click="sleepSheet"><Icon name="moon" /></button>
          <button class="icon-btn" :class="{ on: panel === 'queue' }" aria-label="队列" @click="panel = panel === 'queue' ? 'art' : 'queue'"><Icon name="queue" /></button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.np { position: fixed; inset: 0; z-index: 60; color: #fff; overflow: hidden; background: #222; }
.np-bg { position: absolute; inset: -20%; background-size: cover; background-position: center; filter: blur(60px) saturate(1.6) brightness(.75); transform: scale(1.2); animation: drift 30s ease-in-out infinite alternate; }
.np-bg::after { content: ''; position: absolute; inset: 0; background: #0004; }
@keyframes drift { to { transform: scale(1.4) rotate(8deg); } }
.np-inner { position: relative; height: 100%; max-width: 520px; margin: 0 auto; display: flex; flex-direction: column; padding: calc(env(safe-area-inset-top) + 6px) 28px calc(env(safe-area-inset-bottom) + 16px); }
.grabber { align-self: center; padding: 8px 30px; } .grabber span { display: block; width: 38px; height: 5px; border-radius: 3px; background: #fff7; }
.stage { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.big-art { width: 100%; max-width: 380px; margin: 0 auto; box-shadow: 0 20px 50px #0007; transition: transform .45s cubic-bezier(.3,1.4,.5,1); }
.big-art.paused { transform: scale(.82); box-shadow: 0 8px 24px #0005; }
.stage.lyrics, .stage.queue { justify-content: flex-start; }
.compact { display: flex; align-items: center; gap: 12px; padding: 12px 0; }
.cm { flex: 1; min-width: 0; }
.ct, .ca, .title, .artist { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ct { font-weight: 600; color: #fff; } .ca { color: #fffa; font-size: 14px; }
.lyrics { flex: 1; overflow-y: auto; font-weight: 700; line-height: 1.25; padding-top: 20px; mask-image: linear-gradient(transparent, #000 8%, #000 80%, transparent); scrollbar-width: none; }
.line { padding: 10px 0; color: #fff5; transition: color .3s, transform .3s; transform-origin: left; cursor: pointer; filter: blur(.6px); }
.line.on { color: #fff; filter: none; }
.line.past { color: #fff4; }
.tr { font-size: .62em; margin-top: 4px; font-weight: 600; }
.nolyric { color: #fff8; text-align: center; margin-top: 30%; font-size: 18px; }
.queue { flex: 1; overflow-y: auto; scrollbar-width: none; }
.qhead { display: flex; justify-content: space-between; align-items: center; margin: 8px 0; }
.qrow { display: flex; align-items: center; gap: 12px; padding: 8px 0; cursor: pointer; }
.pill { padding: 6px 12px; border-radius: 8px; background: #fff2; color: #fff; margin-left: 6px; position: relative; }
.pill.on { background: #fffd; color: #000; }
.pill sup { position: absolute; font-size: 9px; right: 4px; top: 2px; }
.info { display: flex; align-items: center; gap: 10px; margin-top: 24px; }
.title { font-size: 21px; font-weight: 700; } .artist { font-size: 19px; color: #fffa; }
.circle { width: 30px; height: 30px; border-radius: 50%; background: #fff3; color: #fff; display: grid; place-items: center; }
.scrub { margin-top: 18px; }
.times { display: flex; justify-content: space-between; font-size: 12px; color: #fff9; margin-top: 4px; font-variant-numeric: tabular-nums; }
input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 7px; border-radius: 4px; background: linear-gradient(90deg, #fffd var(--pct), #fff4 var(--pct)); transition: height .2s; }
input[type=range]:active { height: 11px; }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 0; height: 0; }
input[type=range]::-moz-range-thumb { width: 0; height: 0; border: 0; }
.controls { display: flex; justify-content: space-around; align-items: center; margin: 18px 0; color: #fff; }
.controls .icon-btn { color: #fff; }
.volume { display: flex; gap: 10px; align-items: center; color: #fffa; }
.bottom { display: flex; justify-content: space-around; margin-top: 22px; }
.bottom .icon-btn { color: #fffa; border-radius: 8px; padding: 6px 10px; }
.bottom .on { background: #fff3; color: #fff; }
.txt { font-weight: 700; font-size: 15px; }
.np-enter-active, .np-leave-active { transition: transform .45s cubic-bezier(.2,.9,.25,1); }
.np-enter-from, .np-leave-to { transform: translateY(100%); }
</style>
