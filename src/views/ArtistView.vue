<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { toast } from '../ui'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
import Icon from '../components/Icon.vue'

const route = useRoute()
const lib = useLibrary()
const player = usePlayer()

const artistName = computed(() => String(route.params.name || ''))
const artist = computed(() => lib.artists.find((a) => a.name === artistName.value))
const artistAlbums = computed(() => lib.albums.filter((a) => a.artist === artistName.value))
const sortByPlays = ref(true)

const artistTotalPlays = computed(() =>
  (artist.value?.tracks ?? []).reduce((sum, t) => sum + lib.getPlayCount(t.id), 0),
)
const offlineCount = computed(() =>
  (artist.value?.tracks ?? []).filter((t) => lib.isOffline(t.id)).length,
)
const uncachedCount = computed(() =>
  (artist.value?.tracks ?? []).filter((t) => !t.id.startsWith('local:') && !lib.isOffline(t.id)).length,
)

const orderedTracks = computed(() => {
  const list = artist.value?.tracks ?? []
  if (!sortByPlays.value || artistTotalPlays.value === 0) return list
  return [...list].sort((a, b) => lib.getPlayCount(b.id) - lib.getPlayCount(a.id))
})

const batchStep = ref<{ cur: number; total: number } | null>(null)
let batchAbort: AbortController | null = null

async function cacheArtistTracks() {
  if (!artist.value) return
  if (batchStep.value) {
    batchAbort?.abort()
    batchStep.value = null
    toast('已取消离线缓存')
    return
  }
  if (!uncachedCount.value) return toast('该艺人曲目已全部离线缓存')
  batchAbort = new AbortController()
  const total = uncachedCount.value
  batchStep.value = { cur: 1, total }
  await lib.downloadAll(artist.value.tracks, (cur, tot) => { batchStep.value = { cur, total: tot } }, batchAbort.signal)
  const aborted = batchAbort.signal.aborted
  batchStep.value = null
  batchAbort = null
  if (!aborted) toast(`已完成离线缓存（${total} 首）`)
}
onBeforeUnmount(() => batchAbort?.abort())

function enqueueAll() {
  if (!artist.value) return
  player.addManyToQueue(orderedTracks.value)
  toast(`已将 ${orderedTracks.value.length} 首曲目加入播放队列`)
}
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
            <p class="stats">
              {{ artist.tracks.length }} 首歌曲 · {{ artistAlbums.length }} 张专辑/单曲
              <template v-if="offlineCount"> · {{ offlineCount }} 首已离线</template>
              <template v-if="artistTotalPlays"> · 听过 {{ artistTotalPlays }} 次</template>
            </p>
            <div class="hero-btns">
              <button class="btn primary" @click="player.playList(orderedTracks, 0, { shuffle: false })">
                <Icon name="play" :size="18" />播放
              </button>
              <button class="btn" @click="player.playList(orderedTracks, 0, { shuffle: true })">
                <Icon name="shuffle" :size="18" />随机播放
              </button>
              <button class="btn" @click="enqueueAll">
                <Icon name="queue" :size="18" />加入队列
              </button>
              <button v-if="artist.tracks.some((t) => !t.id.startsWith('local:'))" class="btn" @click="cacheArtistTracks">
                <Icon :name="batchStep ? 'close' : uncachedCount ? 'download' : 'downloaded'" :size="18" />
                <span v-if="batchStep">缓存 {{ batchStep.cur }}/{{ batchStep.total }}</span>
                <span v-else>{{ uncachedCount ? '离线缓存全部' : '已全部离线' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <section>
        <div class="sec-head">
          <h3 class="sec">热门歌曲</h3>
          <button v-if="artistTotalPlays > 0" class="sort-toggle" @click="sortByPlays = !sortByPlays">
            {{ sortByPlays ? '按我的播放热度' : '默认曲库顺序' }}
          </button>
        </div>
        <TrackRow v-for="(t, i) in orderedTracks" :key="t.id" :track="t" :list="orderedTracks" :index="i" />
      </section>

      <section v-if="artistAlbums.length">
        <h3 class="sec">专辑与单曲 ({{ artistAlbums.length }})</h3>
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
  box-shadow: 0 14px 36px rgba(0, 0, 0, .25);
}
.hero-info { flex: 1; min-width: 0; }
.eyebrow { font-size: 12px; font-weight: 700; color: var(--accent); letter-spacing: .08em; text-transform: uppercase; }
.hero-info h1 { margin: 4px 0 6px; font-size: 32px; line-height: 1.15; }
.stats { margin: 0 0 16px; color: var(--label-2); font-size: 14px; }
.hero-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.hero-btns .btn { padding: 10px 14px; font-size: 14px; }
.btn.primary { background: var(--accent); color: #fff; }
.sec-head { display: flex; align-items: baseline; justify-content: space-between; }
.sort-toggle { font-size: 13px; font-weight: 600; color: var(--accent); }
.empty { text-align: center; color: var(--label-2); padding: 40px 0; }
@media (max-width: 600px) {
  .hero-content { flex-direction: column; text-align: center; gap: 14px; }
  .avatar-lg { width: 132px; }
  .hero-btns { justify-content: center; }
}
</style>
