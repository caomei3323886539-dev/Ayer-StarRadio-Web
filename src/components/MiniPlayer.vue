<script setup lang="ts">
import { usePlayer } from '../stores/player'
import { fmtTime } from '../lib/lyrics'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const p = usePlayer()
function onSeek(e: Event) {
  p.seek(Number((e.target as HTMLInputElement).value))
}
</script>

<template>
  <div v-if="p.current" class="mini glass" @click="p.expanded = true">
    <!-- 桌面端左侧播放控制 -->
    <div class="desk-only desk-transport" @click.stop>
      <button class="icon-btn sm" :class="{ active: p.shuffle }" aria-label="随机播放" @click="p.toggleShuffle()"><Icon name="shuffle" :size="16" /></button>
      <button class="icon-btn" aria-label="上一首" @click="p.prev()"><Icon name="prev" :size="20" /></button>
      <button class="icon-btn play-main" aria-label="播放/暂停" @click="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="24" /></button>
      <button class="icon-btn" aria-label="下一首" @click="p.next()"><Icon name="next" :size="20" /></button>
      <button class="icon-btn sm" :class="{ active: p.repeat !== 'off' }" aria-label="循环播放" @click="p.cycleRepeat()">
        <Icon name="repeat" :size="16" /><sup v-if="p.repeat === 'one'" class="rep1">1</sup>
      </button>
    </div>

    <!-- 封面与曲目信息（桌面端含可拖动进度条） -->
    <div class="center-box">
      <Artwork :src="p.current.coverUrl" class="mart" :radius="6" />
      <div class="mmeta">
        <div class="mtitle">{{ p.current.title }}</div>
        <div v-if="p.playError" class="merr" role="alert">{{ p.playError }} · 点击重试</div>
        <div v-else class="msub">{{ p.current.artist }}<template v-if="p.current.album"> — {{ p.current.album }}</template></div>
        <div class="desk-only desk-scrub" @click.stop>
          <span>{{ fmtTime(p.time) }}</span>
          <input
            type="range"
            min="0"
            :max="p.duration || 0"
            step="0.1"
            :value="p.time"
            :style="{ '--pct': (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }"
            @input="onSeek"
          />
          <span>{{ fmtTime(p.duration) }}</span>
        </div>
      </div>
    </div>

    <!-- 移动端右侧按钮 -->
    <div class="mob-only mob-btns" @click.stop>
      <button class="icon-btn" aria-label="播放/暂停" @click="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="26" /></button>
      <button class="icon-btn" aria-label="下一首" @click="p.next()"><Icon name="next" :size="26" /></button>
    </div>

    <!-- 桌面端右侧音量与全屏展开 -->
    <div class="desk-only desk-right" @click.stop>
      <Icon name="volLow" :size="15" class="muted" />
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        v-model.number="p.volume"
        class="vol-range"
        :style="{ '--pct': p.volume * 100 + '%' }"
      />
      <button class="icon-btn" title="展开正在播放与歌词" aria-label="展开全屏播放器" @click="p.expanded = true">
        <Icon name="lyrics" :size="19" />
      </button>
    </div>

    <div class="mob-only mprog" :style="{ width: (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }" />
  </div>
</template>

<style scoped>
.mini {
  position: fixed;
  left: 8px;
  right: 8px;
  bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom));
  height: 60px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 10px;
  z-index: 40;
  overflow: hidden;
  cursor: pointer;
  max-width: 720px;
  margin: 0 auto;
}
.center-box { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; }
.mart { width: 44px; flex: none; box-shadow: 0 2px 8px #0003; }
.mmeta { flex: 1; min-width: 0; }
.mtitle { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.merr { font-size: 12px; color: #ff3b30; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.msub { display: none; font-size: 12px; color: var(--label-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mob-btns { display: flex; align-items: center; gap: 2px; }
.mprog { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--accent); transition: width .25s linear; }
.desk-only { display: none; }

@media (min-width: 900px) {
  .mini {
    left: calc(var(--sidebar-w) + 20px);
    right: 20px;
    bottom: 14px;
    height: 70px;
    max-width: 1020px;
    padding: 0 18px;
    border-radius: 16px;
    gap: 20px;
  }
  .mob-only { display: none !important; }
  .desk-only { display: flex; }
  .mart { width: 48px; }
  .mtitle { font-size: 14px; }
  .msub { display: block; }
  .desk-transport { align-items: center; gap: 4px; flex: none; }
  .icon-btn.sm { color: var(--label-2); position: relative; }
  .icon-btn.sm.active { color: var(--accent); }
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
  .desk-right { align-items: center; gap: 8px; flex: none; }
  .vol-range { width: 78px; }
  .muted { color: var(--label-2); }
}
</style>
