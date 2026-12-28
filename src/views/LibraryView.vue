<script setup lang="ts">
import { useLibrary } from '../stores/library'
import { toast } from '../ui'
import Artwork from '../components/Artwork.vue'
import Icon from '../components/Icon.vue'
const lib = useLibrary()
const links = [
  { to: '/collection/playlists', label: '歌单', icon: 'list' },
  { to: '/collection/albums', label: '专辑', icon: 'note' },
  { to: '/collection/songs', label: '歌曲', icon: 'note' },
  { to: '/collection/favorites', label: '喜爱', icon: 'heart' },
  { to: '/collection/recents', label: '最近播放', icon: 'clock' },
]
function newPl() { const n = prompt('新歌单名称'); if (n) { lib.createPlaylist(n); toast('已创建歌单') } }
</script>

<template>
  <div class="page">
    <header class="large-title"><h1>资料库</h1><button class="icon-btn accent" aria-label="新建歌单" @click="newPl"><Icon name="plus" /></button></header>
    <div class="list">
      <RouterLink v-for="l in links" :key="l.to" :to="l.to" class="li"><Icon :name="l.icon" :size="22" class="accent" /><span>{{ l.label }}</span><Icon name="chevronRight" :size="18" class="chev" /></RouterLink>
    </div>

    <h3 class="sec">我的歌单</h3>
    <div class="grid2">
      <RouterLink v-for="p in lib.playlists" :key="p.id" class="card" :to="`/collection/playlist/${p.id}`">
        <Artwork :src="lib.get(p.trackIds[0])?.coverUrl ?? null" /><div class="ct">{{ p.name }}</div><div class="cs">{{ p.trackIds.length }} 首</div>
      </RouterLink>
      <button class="card" @click="newPl"><div class="addtile"><Icon name="plus" :size="36" /></div><div class="ct">新建歌单</div></button>
    </div>
  </div>
</template>

<style scoped>
.accent { color: var(--accent); }
.list { border-top: .5px solid var(--sep); }
.li { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-bottom: .5px solid var(--sep); font-size: 20px; color: var(--label); text-decoration: none; }
.li span { flex: 1; } .chev { color: var(--label-3); }
.addtile { aspect-ratio: 1; border-radius: 8px; background: var(--fill); display: grid; place-items: center; color: var(--accent); }
</style>
