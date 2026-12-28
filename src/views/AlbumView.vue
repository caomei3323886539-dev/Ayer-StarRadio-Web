<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
import Icon from '../components/Icon.vue'
const route = useRoute()
const lib = useLibrary()
const player = usePlayer()
const album = computed(() => lib.albums.find((a) => a.name === route.params.name))
</script>

<template>
  <div class="page">
    <button class="back" @click="$router.back()"><Icon name="back" :size="22" />返回</button>
    <template v-if="album">
      <div class="ahead">
        <Artwork :src="album.cover" class="acover" :radius="10" />
        <h2>{{ album.name }}</h2>
        <div class="aartist">{{ album.artist }}</div>
        <div class="actions">
          <button class="btn" @click="player.playList(album.tracks, 0, { shuffle: false })"><Icon name="play" :size="18" />播放</button>
          <button class="btn" @click="player.playList(album.tracks, 0, { shuffle: true })"><Icon name="shuffle" :size="18" />随机播放</button>
        </div>
      </div>
      <TrackRow v-for="(t, i) in album.tracks" :key="t.id" :track="t" :list="album.tracks" :index="i" number />
      <p class="foot">{{ album.tracks.length }} 首歌曲</p>
    </template>
    <p v-else class="foot">未找到专辑</p>
  </div>
</template>

<style scoped>
.ahead { text-align: center; margin-bottom: 16px; }
.acover { width: 66%; max-width: 280px; margin: 8px auto 16px; box-shadow: 0 12px 30px #0003; }
.ahead h2 { margin: 0; font-size: 22px; }
.aartist { color: var(--accent); font-size: 20px; margin: 4px 0 16px; }
.actions { display: flex; gap: 12px; }
.actions .btn { flex: 1; }
.foot { color: var(--label-2); font-size: 14px; padding: 12px 0; }
</style>
