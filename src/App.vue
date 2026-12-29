<script setup lang="ts">
import { onMounted } from 'vue'
import { useLibrary } from './stores/library'
import { useSettings } from './stores/settings'
import { initNetworkMonitor, isOnline } from './lib/network'
import DesktopSidebar from './components/DesktopSidebar.vue'
import TabBar from './components/TabBar.vue'
import MiniPlayer from './components/MiniPlayer.vue'
import NowPlaying from './components/NowPlaying.vue'
import ActionSheet from './components/ActionSheet.vue'

useSettings()
const lib = useLibrary()
onMounted(() => {
  initNetworkMonitor(() => {
    if (lib.usingOfflineSnapshot || !lib.tracks.length) void lib.refresh({ notify: true })
  })
  void lib.refresh()
})
</script>

<template>
  <div class="skin-glow" />
  <DesktopSidebar />
  <main class="app-main">
    <div v-if="!isOnline" class="net-banner offline" role="status">
      <span>当前处于离线模式 · 可播放已下载与本机音乐</span>
      <RouterLink to="/collection/offline" class="net-act">查看已下载</RouterLink>
    </div>
    <div v-else-if="lib.usingOfflineSnapshot" class="net-banner warn" role="status">
      <span>网络波动，当前展示本地缓存曲库目录</span>
      <button class="net-act" @click="lib.refresh({ notify: true })">重新同步</button>
    </div>
    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in"><component :is="Component" /></Transition>
    </RouterView>
  </main>
  <MiniPlayer />
  <TabBar />
  <NowPlaying />
  <ActionSheet />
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
.net-act {
  color: var(--accent);
  font-weight: 700;
  white-space: nowrap;
  text-decoration: none;
}
@media (max-width: 899px) {
  .net-banner { margin: calc(env(safe-area-inset-top) + 8px) 20px 0; }
}
@media (min-width: 900px) {
  .net-banner { margin: 14px 36px 0; }
}
</style>
