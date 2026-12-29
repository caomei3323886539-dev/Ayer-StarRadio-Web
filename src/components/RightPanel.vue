<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayer } from '../stores/player'
import { useSettings } from '../stores/settings'
import { findActiveLyricIndex, formatLyricDisplay, formatOffset, type LyricDisplayMode } from '../lib/lyrics'
import { setRightPanel, toast, ui } from '../ui'
import { trackMenu } from '../actions'
import Artwork from './Artwork.vue'
import LyricShareModal from './LyricShareModal.vue'
import Icon from './Icon.vue'

const router = useRouter()
const p = usePlayer()
const settings = useSettings()
const lyricBox = ref<HTMLElement>()
const shareModalOpen = ref(false)
const shareStartIdx = ref(0)
const showOffset = ref(false)

const trackOffset = computed(() => settings.getLyricOffset(p.current?.id))
const activeLine = computed(() => findActiveLyricIndex(p.lyrics, p.time, trackOffset.value))
const displayLines = computed(() => p.lyrics.map((l) => formatLyricDisplay(l, settings.lyricMode)))
const hasTranslation = computed(() => p.lyrics.some((l) => l.tr && l.tr.trim() && l.tr.trim() !== l.text.trim()))
const langShort = computed(() => ({ bilingual: '双', original: '原', translation: '译' })[settings.lyricMode])

watch([activeLine, () => ui.rightPanel], async () => {
  if (ui.rightPanel !== 'lyrics') return
  await nextTick()
  const el = lyricBox.value?.querySelector<HTMLElement>('.rline.on')
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
})

const lyricFont = computed(() => ({ s: '15px', m: '18px', l: '22px' })[settings.lyricSize])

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

function openShare(idx?: number) {
  if (!p.current || !p.lyrics.length) return toast('当前歌曲暂无歌词可分享')
  shareStartIdx.value = idx != null ? idx : Math.max(0, activeLine.value)
  shareModalOpen.value = true
}

function goArtist(name: string) {
  router.push({ name: 'artist', params: { name } })
}
</script>

<template>
  <Transition name="slide-right">
    <aside
      v-if="ui.rightPanel"
      class="rpanel glass"
      role="region"
      aria-label="歌词与待播清单面板"
    >
      <header class="rp-head">
        <div class="rp-tabs" role="tablist" aria-label="右侧面板切换">
          <button
            role="tab"
            :aria-selected="ui.rightPanel === 'lyrics'"
            :class="{ on: ui.rightPanel === 'lyrics' }"
            @click="setRightPanel('lyrics')"
          >
            歌词
          </button>
          <button
            role="tab"
            :aria-selected="ui.rightPanel === 'queue'"
            :class="{ on: ui.rightPanel === 'queue' }"
            @click="setRightPanel('queue')"
          >
            待播 ({{ p.upNextEntries.length }})
          </button>
        </div>
        <button class="icon-btn" aria-label="关闭右侧面板" title="关闭 (Esc)" @click="setRightPanel(null)">
          <Icon name="close" :size="18" />
        </button>
      </header>

      <!-- 当前歌曲摘要 -->
      <div v-if="p.current" class="rp-now">
        <Artwork :src="p.current.coverUrl" style="width: 44px" :radius="6" />
        <div class="rp-meta">
          <div class="rp-title">{{ p.current.title }}</div>
          <button class="rp-artist" @click="goArtist(p.current.artist)">{{ p.current.artist }}</button>
        </div>
        <template v-if="ui.rightPanel === 'lyrics'">
          <button v-if="hasTranslation" class="rp-pill" title="切换双语/原文/译文" @click="cycleLang">{{ langShort }}</button>
          <button class="rp-pill" :class="{ on: showOffset || trackOffset !== 0 }" title="调节歌词时间偏移" @click="showOffset = !showOffset">
            {{ trackOffset === 0 ? '±' : formatOffset(trackOffset) }}
          </button>
          <button class="rp-pill" title="切换歌词字号" @click="cycleLyricSize">Aa</button>
          <button v-if="p.lyrics.length" class="rp-pill" aria-label="生成歌词分享卡片" title="歌词分享卡片" @click="openShare()">
            <Icon name="card" :size="15" />
          </button>
          <button class="rp-pill" aria-label="沉浸式歌词模式 (I)" title="沉浸式歌词 (I)" @click="ui.immersiveLyrics = true">
            <Icon name="expand" :size="15" />
          </button>
        </template>
        <template v-else>
          <button class="rp-pill" :class="{ on: p.shuffle }" aria-label="随机播放" :aria-pressed="p.shuffle" @click="p.toggleShuffle()">
            <Icon name="shuffle" :size="15" />
          </button>
          <button class="rp-pill" :class="{ on: p.repeat !== 'off' }" aria-label="循环模式" :aria-pressed="p.repeat !== 'off'" @click="p.cycleRepeat()">
            <Icon name="repeat" :size="15" /><sup v-if="p.repeat === 'one'">1</sup>
          </button>
        </template>
      </div>

      <div v-if="ui.rightPanel === 'lyrics' && showOffset && p.current" class="rp-offset">
        <button @click="settings.adjustLyricOffset(p.current.id, -0.5)">-0.5s</button>
        <button @click="settings.adjustLyricOffset(p.current.id, -0.1)">-0.1s</button>
        <button class="val" title="点击归零" @click="settings.resetLyricOffset(p.current.id)">{{ formatOffset(trackOffset) }}</button>
        <button @click="settings.adjustLyricOffset(p.current.id, 0.1)">+0.1s</button>
        <button @click="settings.adjustLyricOffset(p.current.id, 0.5)">+0.5s</button>
      </div>

      <!-- 歌词视图 -->
      <div v-if="ui.rightPanel === 'lyrics'" ref="lyricBox" class="rp-body rp-lyrics" :style="{ fontSize: lyricFont }">
        <p v-if="!p.current" class="rp-empty">选择一首歌曲开始聆听</p>
        <p v-else-if="!p.lyrics.length" class="rp-empty">暂无歌词，请欣赏音乐</p>
        <template v-else>
          <button
            v-for="(line, i) in displayLines"
            :key="i"
            class="rline"
            :class="{ on: i === activeLine, past: i < activeLine }"
            @click="p.seek(Math.max(0, p.lyrics[i].time - trackOffset))"
            @contextmenu.prevent="openShare(i)"
          >
            <div>{{ line.primary }}</div>
            <div v-if="line.secondary" class="rtr">{{ line.secondary }}</div>
          </button>
          <div style="height: 36%" />
        </template>
      </div>

      <!-- 待播清单视图 -->
      <div v-else class="rp-body rp-queue">
        <p v-if="!p.current" class="rp-empty">当前没有正在播放的队列</p>
        <template v-else>
          <div class="rp-sec-label">接下来播放</div>
          <div
            v-for="entry in p.upNextEntries"
            :key="entry.queueIndex"
            class="rqrow"
            tabindex="0"
            @click="p.jumpToQueueIndex(entry.queueIndex)"
            @keydown.enter.prevent="p.jumpToQueueIndex(entry.queueIndex)"
            @contextmenu.prevent="trackMenu(entry.track, { queueIndex: entry.queueIndex, event: $event })"
          >
            <Artwork :src="entry.track.coverUrl" style="width: 40px" :radius="5" />
            <div class="rp-meta">
              <div class="rp-title">{{ entry.track.title }}</div>
              <div class="rp-sub">{{ entry.track.artist }}</div>
            </div>
            <button class="icon-btn rqdel" aria-label="从待播清单移除" @click.stop="p.removeFromQueue(entry.queueIndex)">
              <Icon name="close" :size="15" />
            </button>
          </div>
          <p v-if="!p.upNextEntries.length" class="rp-empty">队列已到末尾</p>
        </template>
      </div>

      <LyricShareModal
        v-if="shareModalOpen && p.current"
        :track="p.current"
        :lines="p.lyrics"
        :initial-index="shareStartIdx"
        @close="shareModalOpen = false"
      />
    </aside>
  </Transition>
</template>

<style scoped>
.rpanel {
  display: none;
}
@media (min-width: 768px) and (min-height: 521px) {
  .rpanel {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: var(--right-panel-w);
    z-index: 43;
    display: flex;
    flex-direction: column;
    border-left: .5px solid var(--sep);
    padding-bottom: 94px;
  }
}
.rp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 14px 10px;
  border-bottom: .5px solid var(--sep);
}
.rp-tabs {
  display: flex;
  flex: 1;
  background: var(--fill);
  border-radius: 9px;
  padding: 2px;
}
.rp-tabs button {
  flex: 1;
  padding: 6px 10px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--label-2);
}
.rp-tabs button.on {
  background: var(--bg-elev);
  color: var(--label);
  box-shadow: 0 1px 4px rgba(0, 0, 0, .1);
}
.rp-now {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: .5px solid var(--sep);
}
.rp-meta { flex: 1; min-width: 0; }
.rp-title, .rp-artist, .rp-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rp-title { font-size: 14px; font-weight: 600; color: var(--label); }
.rp-artist { font-size: 12px; color: var(--accent); display: block; max-width: 100%; text-align: left; }
.rp-artist:hover { text-decoration: underline; }
.rp-sub { font-size: 12px; color: var(--label-2); }
.rp-pill {
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--fill);
  color: var(--label);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.rp-pill.on { background: var(--accent); color: #fff; }
.rp-pill sup { position: absolute; font-size: 8px; top: 1px; right: 2px; }
.rp-offset {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 12px;
  border-bottom: .5px solid var(--sep);
}
.rp-offset button {
  padding: 4px 7px;
  border-radius: 6px;
  background: var(--fill);
  color: var(--label);
  font-size: 11px;
  font-weight: 600;
}
.rp-offset button.val {
  background: var(--accent);
  color: #fff;
  min-width: 46px;
  font-variant-numeric: tabular-nums;
}
.rp-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  scrollbar-width: thin;
}
.rp-lyrics { display: flex; flex-direction: column; gap: 6px; }
.rline {
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 10px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--label-2);
  transition: color .2s, background .2s;
}
.rline:hover { background: var(--fill); }
.rline.on {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.rline.past { opacity: .65; }
.rtr { font-size: .74em; font-weight: 500; margin-top: 3px; opacity: .88; }
.rp-sec-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--label-2);
  letter-spacing: .04em;
  text-transform: uppercase;
  margin-bottom: 8px;
}
.rqrow {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 9px;
  cursor: pointer;
}
.rqrow:hover { background: var(--fill); }
.rqdel { color: var(--label-2); opacity: .7; }
.rqdel:hover { color: #ff3b30; opacity: 1; }
.rp-empty {
  text-align: center;
  color: var(--label-2);
  font-size: 14px;
  margin-top: 40%;
}
.slide-right-enter-active, .slide-right-leave-active { transition: transform .24s cubic-bezier(.2, .9, .3, 1); }
.slide-right-enter-from, .slide-right-leave-to { transform: translateX(100%); }
</style>
