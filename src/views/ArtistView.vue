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

const artistName = computed(() => String(route.params.name || ''))
const artist = computed(() => lib.artists.find((a) => a.name === artistName.value))
const artistAlbums = computed(() => lib.albums.filter((a) => a.artist === artistName.value))
</script>

<template>
  <div class="page">
    <button class="back" @click="$router.back()"><Icon name="back" :size="22" />返回</button>
    <template v-if="artist">
      <div class="artist-hero">
        <div class="hero-blur" :style="{ backgroundImage: artist.cover ? `url(${artist.cover})` : undefined }" />
        <div class="hero-content">
          <Artwork :src="artist.cover" class="avatar-lg" :radius="999" />
          <div class="hero-info">
            <div class="eyebrow">艺人</div>
            <h1>{{ artist.name }}</h1>
            <p class="stats">{{ artist.tracks.length }} 首歌曲 · {{ artistAlbums.length }} 张专辑/单曲</p>
            <div class="hero-btns">
              <button class="btn primary" @click="player.playList(artist.tracks, 0, { shuffle: false })">
                <Icon name="play" :size="18" />播放
              </button>
              <button class="btn" @click="player.playList(artist.tracks, 0, { shuffle: true })">
                <Icon name="shuffle" :size="18" />随机播放
              </button>
            </div>
          </div>
        </div>
      </div>

      <section>
        <h3 class="sec">热门歌曲</h3>
        <TrackRow v-for="(t, i) in artist.tracks" :key="t.id" :track="t" :list="artist.tracks" :index="i" />
      </section>

      <section v-if="artistAlbums.length">
        <h3 class="sec">专辑与单曲</h3>
        <div class="grid2">
          <RouterLink v-for="a in artistAlbums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
            <Artwork :src="a.cover" />
            <div class="ct">{{ a.name }}</div>
            <div class="cs">{{ a.tracks.length }} 首</div>
          </RouterLink>
        </div>
      </section>
    </template>
    <p v-else class="empty">未找到该艺人</p>
  </div>
</template>

<style scoped>
.artist-hero {
  position: relative;
  border-radius: 18px;
  overflow: hidden;
  padding: 28px 22px;
  margin: 8px 0 10px;
  background: var(--fill);
}
.hero-blur {
  position: absolute;
  inset: -30%;
  background-size: cover;
  background-position: center;
  filter: blur(50px) saturate(1.5);
  opacity: .35;
  pointer-events: none;
}
.hero-content {
  position: relative;
  display: flex;
  align-items: center;
  gap: 24px;
}
.avatar-lg {
  width: 148px;
  flex: none;
  border-radius: 50% !important;
  box-shadow: 0 14px 36px rgba(0,0,0,.25);
}
.hero-info { flex: 1; min-width: 0; }
.eyebrow { font-size: 12px; font-weight: 700; color: var(--accent); letter-spacing: .08em; text-transform: uppercase; }
.hero-info h1 { margin: 4px 0 6px; font-size: 32px; line-height: 1.15; }
.stats { margin: 0 0 16px; color: var(--label-2); font-size: 14px; }
.hero-btns { display: flex; gap: 10px; flex-wrap: wrap; }
.btn.primary { background: var(--accent); color: #fff; }
.empty { text-align: center; color: var(--label-2); padding: 40px 0; }
@media (max-width: 600px) {
  .hero-content { flex-direction: column; text-align: center; gap: 14px; }
  .avatar-lg { width: 132px; }
  .hero-btns { justify-content: center; }
}
</style>
