<script setup lang="ts">
import { onMounted } from 'vue'
import { useLibrary } from './stores/library'
import { useSettings } from './stores/settings'
import DesktopSidebar from './components/DesktopSidebar.vue'
import TabBar from './components/TabBar.vue'
import MiniPlayer from './components/MiniPlayer.vue'
import NowPlaying from './components/NowPlaying.vue'
import ActionSheet from './components/ActionSheet.vue'

useSettings()
const lib = useLibrary()
onMounted(() => lib.refresh())
</script>

<template>
  <div class="skin-glow" />
  <DesktopSidebar />
  <main class="app-main">
    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in"><component :is="Component" /></Transition>
    </RouterView>
  </main>
  <MiniPlayer />
  <TabBar />
  <NowPlaying />
  <ActionSheet />
</template>
