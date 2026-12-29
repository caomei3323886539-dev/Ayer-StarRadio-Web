<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLibrary } from './stores/library'
import { usePlayer } from './stores/player'
import { useSettings } from './stores/settings'
import { initNetworkMonitor, isOnline } from './lib/network'
import { applyAppUpdate, updateAvailable } from './lib/pwa'
import { dismissFatalError, lastFatalError } from './lib/logger'
import { syncMediaPlaybackState, syncMediaPositionState } from './lib/backgroundAudio'
import { handleGlobalKeydown } from './lib/shortcuts'
import { closeMenus, setRightPanel, toast, toggleRightPanel, ui } from './ui'
import DesktopSidebar from './components/DesktopSidebar.vue'
import RightPanel from './components/RightPanel.vue'
import TabBar from './components/TabBar.vue'
import MiniPlayer from './components/MiniPlayer.vue'
import NowPlaying from './components/NowPlaying.vue'
import ImmersiveLyrics from './components/ImmersiveLyrics.vue'
import ActionSheet from './components/ActionSheet.vue'
import ContextMenu from './components/ContextMenu.vue'
import ShortcutsModal from './components/ShortcutsModal.vue'

useSettings()
const router = useRouter()
const lib = useLibrary()
const player = usePlayer()
const lastVol = ref(1)

function onKeyDown(e: KeyboardEvent) {
  handleGlobalKeydown(e, {
    togglePlay: () => player.toggle(),
    seekBy: (delta) => {
      if (!player.current) return
      const next = Math.max(0, Math.min(player.duration || 0, player.time + delta))
      player.seek(next)
    },
    prev: () => player.prev(),
    next: () => player.next(),
    volumeBy: (delta) => {
      player.volume = Math.max(0, Math.min(1, Math.round((player.volume + delta) * 100) / 100))
      toast(`音量 ${Math.round(player.volume * 100)}%`)
    },
    toggleMute: () => {
      if (player.volume > 0) {
        lastVol.value = player.volume
        player.volume = 0
        toast('已静音')
      } else {
        player.volume = lastVol.value || 0.8
        toast(`音量 ${Math.round(player.volume * 100)}%`)
      }
    },
    toggleLyrics: () => {
      if (window.innerWidth >= 768 && window.innerHeight >= 521) toggleRightPanel('lyrics')
      else if (player.current) player.expanded = !player.expanded
    },
    toggleImmersive: () => {
      if (!player.current) return toast('请先播放一首歌曲')
      player.expanded = false
      ui.immersiveLyrics = !ui.immersiveLyrics
    },
    toggleQueue: () => {
      if (window.innerWidth >= 768 && window.innerHeight >= 521) toggleRightPanel('queue')
      else if (player.current) player.expanded = !player.expanded
    },
    toggleShuffle: () => {
      player.toggleShuffle()
      toast(player.shuffle ? '已开启随机播放' : '已关闭随机播放')
    },
    cycleRepeat: () => {
      player.cycleRepeat()
      const labels = { off: '关闭循环', all: '列表循环', one: '单曲循环' }
      toast(labels[player.repeat])
    },
    toggleFavorite: () => {
      if (!player.current) return
      lib.toggleFav(player.current.id)
      toast(lib.isFav(player.current.id) ? '已添加到喜爱' : '已取消喜爱')
    },
    focusSearch: () => {
      const sideInput = document.getElementById('sidebar-search-input') as HTMLInputElement | null
      if (sideInput && window.innerWidth >= 768 && window.innerHeight >= 521) {
        sideInput.focus()
        sideInput.select()
        return
      }
      void router.push('/search').then(() => {
        setTimeout(() => document.querySelector<HTMLInputElement>('.searchbar input')?.focus(), 50)
      })
    },
    toggleHelp: () => {
      ui.shortcutsOpen = !ui.shortcutsOpen
    },
    escape: () => {
      if (ui.contextMenu || ui.sheet) return closeMenus()
      if (ui.shortcutsOpen) { ui.shortcutsOpen = false; return }
      if (ui.immersiveLyrics) { ui.immersiveLyrics = false; return }
      if (player.expanded) { player.expanded = false; return }
      if (ui.rightPanel) setRightPanel(null)
    },
  })
}

function onPageHide() {
  player.persistSession(true)
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    player.persistSession(true)
  } else if (document.visibilityState === 'visible') {
    syncMediaPlaybackState(player.playing, Boolean(player.current))
    if (player.current && player.duration > 0) {
      syncMediaPositionState(player.duration, player.time, player.rate)
    }
  }
}

onMounted(() => {
  initNetworkMonitor(() => {
    if (lib.usingOfflineSnapshot || !lib.tracks.length) void lib.refresh({ notify: true })
  })
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pagehide', onPageHide)
  document.addEventListener('visibilitychange', onVisibilityChange)
  void lib.refresh().finally(() => {
    player.restoreSession()
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pagehide', onPageHide)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <a href="#main-content" class="skip-link">跳至主内容</a>
  <div class="skin-glow" aria-hidden="true" />
  <DesktopSidebar />
  <main id="main-content" class="app-main" :class="{ 'has-rpanel': !!ui.rightPanel }" tabindex="-1">
    <div v-if="lastFatalError" class="net-banner err" role="alert" aria-live="assertive">
      <span>{{ lastFatalError }}</span>
      <span style="display:inline-flex;gap:12px">
        <RouterLink to="/cache" class="net-act" @click="dismissFatalError">查看日志</RouterLink>
        <button class="net-act" @click="dismissFatalError">忽略</button>
      </span>
    </div>
    <div v-if="updateAvailable" class="net-banner warn" role="status" aria-live="polite">
      <span>发现星音电台新版本，点击即可刷新体验</span>
      <button class="net-act" @click="applyAppUpdate">立即更新</button>
    </div>
    <div v-if="!isOnline" class="net-banner offline" role="status" aria-live="polite">
      <span>当前处于离线模式 · 可播放已下载与本机音乐</span>
      <RouterLink to="/collection/offline" class="net-act">查看已下载</RouterLink>
    </div>
    <div v-else-if="lib.usingOfflineSnapshot" class="net-banner warn" role="status" aria-live="polite">
      <span>网络波动，当前展示本地缓存曲库目录</span>
      <button class="net-act" @click="lib.refresh({ notify: true })">重新同步</button>
    </div>
    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in"><component :is="Component" /></Transition>
    </RouterView>
  </main>
  <RightPanel />
  <MiniPlayer />
  <TabBar />
  <NowPlaying />
  <ImmersiveLyrics />
  <ActionSheet />
  <ContextMenu />
  <ShortcutsModal />
</template>

<style scoped>
.net-banner {
  max-width: 1008px;
  margin: 10px auto 0;
  padding: 8px 16px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.net-banner.offline {
  background: color-mix(in srgb, #ff9500 18%, var(--bg-card));
  color: var(--label);
  box-shadow: inset 0 0 0 .5px rgba(255, 149, 0, .45);
}
.net-banner.warn {
  background: color-mix(in srgb, var(--accent) 14%, var(--bg-card));
  color: var(--label);
  box-shadow: inset 0 0 0 .5px color-mix(in srgb, var(--accent) 40%, transparent);
}
.net-banner.err {
  background: color-mix(in srgb, #ff3b30 16%, var(--bg-card));
  color: var(--label);
  box-shadow: inset 0 0 0 .5px rgba(255, 59, 48, .48);
}
.net-act {
  color: var(--accent);
  font-weight: 700;
  white-space: nowrap;
  text-decoration: none;
}
@media (max-width: 767px) {
  .net-banner { margin: calc(env(safe-area-inset-top) + 8px) 20px 0; }
}
@media (min-width: 768px) {
  .net-banner { margin: 14px 32px 0; }
}
</style>
