<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayer } from '../stores/player'
import { useLibrary } from '../stores/library'
import { fmtTime } from '../lib/lyrics'
import { toggleRightPanel, ui } from '../ui'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const router = useRouter()
const p = usePlayer()
const lib = useLibrary()
const lastVol = ref(1)

function onSeek(e: Event) {
  p.seek(Number((e.target as HTMLInputElement).value))
}

function toggleMute() {
  if (p.volume > 0) {
    lastVol.value = p.volume
    p.volume = 0
  } else {
    p.volume = lastVol.value || 0.8
  }
}

function openNowPlaying() {
  if (p.current) p.expanded = true
  else p.toggle()
}

function goArtist() {
  if (p.current) void router.push({ name: 'artist', params: { name: p.current.artist } })
}
</script>

<template>
  <div
    class="mini glass"
    :class="{ idle: !p.current, 'has-panel': !!ui.rightPanel }"
    role="region"
    aria-label="播放控制栏"
    @click="openNowPlaying"
  >
    <!-- 平板/桌面端左侧播放控制 -->
    <div class="desk-only desk-transport" @click.stop>
      <button class="icon-btn sm" :class="{ active: p.shuffle }" aria-label="随机播放 (S)" :aria-pressed="p.shuffle" title="随机播放 (S)" @click="p.toggleShuffle()">
        <Icon name="shuffle" :size="16" />
      </button>
      <button class="icon-btn" aria-label="上一首 (Shift+←)" title="上一首" @click="p.prev()">
        <Icon name="prev" :size="20" />
      </button>
      <button class="icon-btn play-main" aria-label="播放或暂停 (空格)" :aria-pressed="p.playing" title="播放/暂停 (空格)" @click="p.toggle()">
        <Icon :name="p.playing ? 'pause' : 'play'" :size="24" />
      </button>
      <button class="icon-btn" aria-label="下一首 (Shift+→)" title="下一首" @click="p.next()">
        <Icon name="next" :size="20" />
      </button>
      <button class="icon-btn sm" :class="{ active: p.repeat !== 'off' }" aria-label="循环播放 (R)" :aria-pressed="p.repeat !== 'off'" title="循环模式 (R)" @click="p.cycleRepeat()">
        <Icon name="repeat" :size="16" /><sup v-if="p.repeat === 'one'" class="rep1">1</sup>
      </button>
    </div>

    <!-- 封面与曲目信息（平板/桌面端含可拖动进度条） -->
    <div class="center-box">
      <Artwork :src="p.current?.coverUrl ?? null" class="mart" :radius="6" />
      <div class="mmeta">
        <template v-if="p.current">
          <div class="mtitle-row">
            <span class="mtitle">{{ p.current.title }}</span>
            <button
              class="desk-only fav-mini"
              :class="{ on: lib.isFav(p.current.id) }"
              aria-label="喜爱歌曲 (F)"
              :aria-pressed="lib.isFav(p.current.id)"
              title="喜爱 (F)"
              @click.stop="lib.toggleFav(p.current.id)"
            >
              <Icon :name="lib.isFav(p.current.id) ? 'heartFill' : 'heart'" :size="15" />
            </button>
          </div>
          <div v-if="p.playError" class="merr" role="alert">{{ p.playError }} · 点击重试</div>
          <button v-else class="msub" @click.stop="goArtist">
            {{ p.current.artist }}<template v-if="p.current.album"> — {{ p.current.album }}</template>
          </button>
        </template>
        <template v-else>
          <div class="mtitle idle-title">星音电台 · Ayer StarRadio</div>
          <div class="msub idle-sub">点击播放按钮或任意歌曲开始聆听</div>
        </template>

        <div class="desk-only desk-scrub" @click.stop>
          <span>{{ fmtTime(p.time) }}</span>
          <input
            type="range"
            min="0"
            :max="p.duration || 0"
            step="0.1"
            :value="p.time"
            :disabled="!p.current"
            aria-label="播放进度"
            :style="{ '--pct': (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }"
            @input="onSeek"
          />
          <span>{{ fmtTime(p.duration) }}</span>
        </div>
      </div>
    </div>

    <!-- 移动端右侧按钮 -->
    <div v-if="p.current" class="mob-only mob-btns" @click.stop>
      <button class="icon-btn" aria-label="播放或暂停" @click="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="26" /></button>
      <button class="icon-btn" aria-label="下一首" @click="p.next()"><Icon name="next" :size="26" /></button>
    </div>

    <!-- 平板/桌面端右侧音量、歌词/待播侧栏开关与全屏展开 -->
    <div class="desk-only desk-right" @click.stop>
      <button class="icon-btn sm" :class="{ active: p.volume === 0 }" aria-label="静音或取消静音 (M)" title="静音 (M)" @click="toggleMute">
        <Icon :name="p.volume > 0.5 ? 'volHigh' : 'volLow'" :size="16" />
      </button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        v-model.number="p.volume"
        class="vol-range"
        aria-label="音量"
        :style="{ '--pct': p.volume * 100 + '%' }"
      />
      <button
        class="icon-btn sm"
        :class="{ active: ui.rightPanel === 'lyrics' }"
        aria-label="切换右侧歌词面板 (L)"
        :aria-pressed="ui.rightPanel === 'lyrics'"
        title="歌词面板 (L)"
        @click="toggleRightPanel('lyrics')"
      >
        <Icon name="lyrics" :size="18" />
      </button>
      <button
        class="icon-btn sm"
        :class="{ active: ui.rightPanel === 'queue' }"
        aria-label="切换右侧待播清单 (Q)"
        :aria-pressed="ui.rightPanel === 'queue'"
        title="待播清单 (Q)"
        @click="toggleRightPanel('queue')"
      >
        <Icon name="queue" :size="18" />
      </button>
      <button
        v-if="p.current"
        class="icon-btn sm"
        aria-label="展开全屏正在播放"
        title="全屏正在播放"
        @click="p.expanded = true"
      >
        <Icon name="expand" :size="17" />
      </button>
    </div>

    <div v-if="p.current" class="mob-only mprog" :style="{ width: (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }" />
  </div>
</template>

<style scoped>
.mini {
  position: fixed;
  left: max(8px, env(safe-area-inset-left));
  right: max(8px, env(safe-area-inset-right));
  bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom));
  height: 60px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 10px;
  z-index: 44;
  overflow: hidden;
  cursor: pointer;
  max-width: 720px;
  margin: 0 auto;
}
/* 移动端（含手机横屏）未选歌时不占屏 */
@media (max-width: 767px), (max-height: 520px) and (orientation: landscape) {
  .mini.idle { display: none; }
}
/* 手机横屏收紧高度 */
@media (max-height: 520px) and (orientation: landscape) {
  .mini { height: 48px; bottom: calc(var(--tabbar-h) + 4px); border-radius: 12px; }
  .mart { width: 36px; }
}
.center-box { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; }
.mart { width: 44px; flex: none; box-shadow: 0 2px 8px #0003; }
.mmeta { flex: 1; min-width: 0; }
.mtitle-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.mtitle { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.idle-title { color: var(--label-2); font-weight: 600; }
.merr { font-size: 12px; color: #ff3b30; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.msub { display: none; font-size: 12px; color: var(--label-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left; max-width: 100%; }
.msub:hover:not(.idle-sub) { text-decoration: underline; }
.mob-btns { display: flex; align-items: center; gap: 2px; }
.mprog { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--accent); transition: width .25s linear; }
.desk-only { display: none; }

@media (min-width: 768px) and (min-height: 521px) {
  .mini {
    left: calc(var(--sidebar-w) + 16px);
    right: 16px;
    bottom: 12px;
    height: 74px;
    max-width: none;
    margin: 0;
    padding: 0 18px;
    border-radius: 16px;
    gap: 18px;
    transition: right .24s cubic-bezier(.2, .9, .3, 1);
  }
  .mob-only { display: none !important; }
  .desk-only { display: flex; }
  .mart { width: 50px; }
  .mtitle { font-size: 14px; }
  .msub { display: block; }
  .fav-mini { color: var(--label-2); padding: 2px; border-radius: 50%; flex: none; }
  .fav-mini.on { color: #ff2d55; }
  .desk-transport { align-items: center; gap: 3px; flex: none; }
  .icon-btn.sm { color: var(--label-2); position: relative; }
  .icon-btn.sm.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .rep1 { position: absolute; top: 2px; right: 2px; font-size: 9px; font-weight: 700; }
  .desk-scrub { align-items: center; gap: 8px; margin-top: 3px; font-size: 11px; color: var(--label-2); font-variant-numeric: tabular-nums; }
  .desk-scrub input[type=range], .vol-range {
    -webkit-appearance: none;
    appearance: none;
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(90deg, var(--accent) var(--pct), var(--fill) var(--pct));
    cursor: pointer;
  }
  .desk-scrub input[type=range] { flex: 1; }
  .desk-scrub input[type=range]::-webkit-slider-thumb, .vol-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent);
  }
  .desk-scrub input[type=range]::-moz-range-thumb, .vol-range::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border: 0;
    border-radius: 50%;
    background: var(--accent);
  }
  .desk-right { align-items: center; gap: 4px; flex: none; }
  .vol-range { width: 72px; margin-right: 4px; }
}
@media (min-width: 1160px) and (min-height: 521px) {
  .mini.has-panel {
    right: calc(var(--right-panel-w) + 16px);
  }
}
</style>
