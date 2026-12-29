<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { useSettings } from '../stores/settings'
import { toast, ui } from '../ui'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const lib = useLibrary()
const player = usePlayer()
const settings = useSettings()

const skin = computed(() => settings.currentSkin)
const featuredCovers = computed(() => lib.allTracks.slice(0, 3).map((t) => t.coverUrl))

function playRadio() {
  if (!lib.allTracks.length) return
  player.playList(lib.allTracks, 0, { shuffle: true })
}

function switchSkin() {
  const next = settings.cycleSkin()
  toast(`已切换角色主题：${next.name}`)
}

function openImmersive() {
  if (!player.current && lib.allTracks.length) {
    player.playList(lib.allTracks, 0, { shuffle: false })
  }
  if (player.current) ui.immersiveLyrics = true
}
</script>

<template>
  <section class="cbanner" :class="`pat-${skin.pattern}`" aria-label="角色主题横幅">
    <!-- 装饰性星辉/蔷薇光斑 -->
    <div class="cb-decor" aria-hidden="true">
      <span class="spark s1" />
      <span class="spark s2" />
      <span class="spark s3" />
    </div>

    <div class="cb-body">
      <div class="cb-top">
        <span class="cb-badge">{{ skin.badge }}</span>
        <button class="cb-switch" title="一键切换角色皮肤" @click="switchSkin">
          <span class="sw-dot" />
          <span>{{ skin.name }} · 切换主题</span>
        </button>
      </div>

      <h2 class="cb-title">星音电台 · 艾耶尔大陆</h2>
      <p class="cb-tagline">{{ skin.tagline }}</p>

      <div class="cb-actions">
        <button class="cb-btn primary" @click="playRadio">
          <Icon name="play" :size="17" />
          <span>随机收听电台（{{ lib.allTracks.length }} 首）</span>
        </button>
        <button class="cb-btn ghost" @click="openImmersive">
          <Icon name="lyrics" :size="17" />
          <span>沉浸歌词舞台</span>
        </button>
      </div>
    </div>

    <!-- 右侧封面叠层装饰（桌面/平板展现） -->
    <div v-if="featuredCovers.length" class="cb-artstack" aria-hidden="true">
      <Artwork v-if="featuredCovers[2]" :src="featuredCovers[2]" class="st st3" :radius="12" />
      <Artwork v-if="featuredCovers[1]" :src="featuredCovers[1]" class="st st2" :radius="12" />
      <Artwork :src="featuredCovers[0]" class="st st1" :radius="14" />
    </div>
  </section>
</template>

<style scoped>
.cbanner {
  position: relative;
  border-radius: 20px;
  overflow: hidden;
  background: var(--banner-bg);
  color: var(--banner-text);
  padding: 24px 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, .16), inset 0 1px 0 rgba(255, 255, 255, .28);
  transition: background .5s ease;
}
.cb-decor { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.spark {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, .36), transparent 68%);
}
.s1 { width: 260px; height: 260px; top: -90px; left: -40px; }
.s2 { width: 320px; height: 320px; right: -60px; bottom: -130px; opacity: .7; }
.s3 { width: 120px; height: 120px; top: 24%; right: 34%; opacity: .45; }
.pat-petals .s2 { background: radial-gradient(circle, rgba(255, 165, 196, .42), transparent 68%); }

.cb-body { position: relative; flex: 1; min-width: 0; z-index: 1; }
.cb-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.cb-badge {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .06em;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .18);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.cb-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(0, 0, 0, .24);
  color: #fff;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, .22);
  transition: transform .18s ease, background .2s ease;
}
.cb-switch:hover { background: rgba(0, 0, 0, .38); transform: translateY(-1px); }
.sw-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--skin-1); box-shadow: 0 0 8px var(--skin-1); }

.cb-title { margin: 0; font-size: clamp(22px, 3vw, 30px); font-weight: 800; letter-spacing: -.01em; line-height: 1.2; }
.cb-tagline { margin: 8px 0 18px; font-size: 14px; line-height: 1.55; color: var(--banner-sub); max-width: 520px; }

.cb-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.cb-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 10px 18px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 700;
  transition: transform .18s ease, opacity .18s ease, background .2s ease;
}
.cb-btn:active { transform: scale(.97); }
.cb-btn.primary { background: #ffffff; color: #111827; box-shadow: 0 6px 18px rgba(0, 0, 0, .22); }
.cb-btn.ghost { background: rgba(255, 255, 255, .18); color: #fff; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, .24); }
.cb-btn.ghost:hover { background: rgba(255, 255, 255, .28); }

.cb-artstack {
  position: relative;
  width: 196px;
  height: 168px;
  flex: none;
  z-index: 1;
}
.st { position: absolute; width: 132px; box-shadow: 0 14px 32px rgba(0, 0, 0, .35); transition: transform .35s cubic-bezier(.22, 1, .36, 1); }
.st1 { left: 0; top: 18px; z-index: 3; }
.st2 { left: 36px; top: 8px; transform: rotate(7deg) scale(.92); opacity: .88; z-index: 2; }
.st3 { left: 64px; top: 20px; transform: rotate(14deg) scale(.84); opacity: .66; z-index: 1; }
.cbanner:hover .st2 { transform: rotate(10deg) translateX(6px) scale(.92); }
.cbanner:hover .st3 { transform: rotate(18deg) translateX(12px) scale(.84); }

@media (max-width: 720px) {
  .cbanner { padding: 18px; border-radius: 16px; }
  .cb-artstack { display: none; }
  .cb-tagline { margin: 6px 0 14px; font-size: 13px; }
  .cb-btn { padding: 9px 14px; font-size: 13px; }
}
</style>
