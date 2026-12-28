<script setup lang="ts">
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
const lib = useLibrary()
const player = usePlayer()
</script>

<template>
  <div class="page">
    <header class="large-title"><h1>浏览</h1></header>
    <div class="tiles">
      <button class="tile" style="--a:#ff375f;--b:#ff9f0a" @click="player.playList(lib.allTracks, 0, { shuffle: true })">随机电台</button>
      <RouterLink class="tile" style="--a:var(--skin-2);--b:var(--skin-3)" to="/collection/songs">全部歌曲</RouterLink>
      <RouterLink class="tile" style="--a:#5e5ce6;--b:#bf5af2" to="/collection/artists">全部艺人</RouterLink>
      <RouterLink class="tile" style="--a:#30b0c7;--b:#34c759" to="/collection/offline">离线畅听</RouterLink>
    </div>

    <h3 class="sec">全部专辑</h3>
    <div class="grid2">
      <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
        <Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div><div class="cs">{{ a.artist }} · {{ a.tracks.length }} 首</div>
      </RouterLink>
    </div>

    <h3 class="sec">热门单曲</h3>
    <TrackRow v-for="(t, i) in lib.allTracks.slice(0, 8)" :key="t.id" :track="t" :list="lib.allTracks" :index="i" />
  </div>
</template>

<style scoped>
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 12px; margin-bottom: 8px; }
.tile { height: 96px; border-radius: 12px; padding: 14px; color: #fff; font-weight: 700; font-size: 17px; display: flex; align-items: flex-end; text-decoration: none; background: linear-gradient(135deg, var(--a), var(--b)); text-align: left; box-shadow: 0 6px 18px #0001; }
.tile:active { transform: scale(.97); }
</style>
