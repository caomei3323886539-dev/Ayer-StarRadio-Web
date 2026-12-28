<script setup lang="ts">
import { usePlayer } from '../stores/player'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'
const p = usePlayer()
</script>

<template>
  <div v-if="p.current" class="mini glass" @click="p.expanded = true">
    <Artwork :src="p.current.coverUrl" class="mart" :radius="6" />
    <div class="mtitle">{{ p.current.title }}</div>
    <button class="icon-btn" aria-label="播放/暂停" @click.stop="p.toggle()"><Icon :name="p.playing ? 'pause' : 'play'" :size="26" /></button>
    <button class="icon-btn" aria-label="下一首" @click.stop="p.next()"><Icon name="next" :size="26" /></button>
    <div class="mprog" :style="{ width: (p.duration ? (p.time / p.duration) * 100 : 0) + '%' }" />
  </div>
</template>

<style scoped>
.mini { position: fixed; left: 8px; right: 8px; bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom)); height: 60px; border-radius: 14px; display: flex; align-items: center; gap: 12px; padding: 0 8px; z-index: 40; overflow: hidden; cursor: pointer; max-width: 720px; margin: 0 auto; }
.mart { width: 44px; flex: none; box-shadow: 0 2px 8px #0003; }
.mtitle { flex: 1; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mprog { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--accent); transition: width .25s linear; }
</style>
