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
const album = computed(() => lib.albums.find((a) => a.name === route.params.name))

const batchStep = ref<{ cur: number; total: number } | null>(null)
let batchAbort: AbortController | null = null
const uncachedCount = computed(() => (album.value?.tracks ?? []).filter((t) => !t.id.startsWith('local:') && !lib.isOffline(t.id)).length)
const hasOnline = computed(() => (album.value?.tracks ?? []).some((t) => !t.id.startsWith('local:')))
const lyricsCount = computed(() => (album.value?.tracks ?? []).filter((t) => Boolean(t.lyrics || t.lyricsUrl)).length)
const releaseYear = computed(() => {
  const d = album.value?.tracks.find((t) => t.publishedAt)?.publishedAt
  return d ? d.slice(0, 10) : null
})
const allFav = computed(() => (album.value?.tracks ?? []).length > 0 && (album.value?.tracks ?? []).every((t) => lib.isFav(t.id)))
const moreByArtist = computed(() =>
  album.value ? lib.albums.filter((a) => a.artist === album.value!.artist && a.name !== album.value!.name).slice(0, 6) : [],
)

function enqueueAlbum() {
  if (!album.value) return
  player.addManyToQueue(album.value.tracks)
  toast(`已将「${album.value.name}」全部 ${album.value.tracks.length} 首加入队列`)
}

function toggleFavAlbum() {
  if (!album.value) return
  const ids = album.value.tracks.map((t) => t.id)
  if (allFav.value) {
    lib.batchRemoveFavorites(ids)
    toast('已取消收藏本专辑曲目')
  } else {
    lib.batchAddFavorites(ids)
    toast(`已收藏本专辑全部 ${ids.length} 首曲目`)
  }
}

async function cacheAlbum() {
  if (!album.value) return
  if (batchStep.value) {
    batchAbort?.abort()
    batchStep.value = null
    toast('已取消离线缓存')
    return
  }
  if (!uncachedCount.value) return toast('本专辑已全部离线缓存')
  batchAbort = new AbortController()
  const total = uncachedCount.value
  batchStep.value = { cur: 1, total }
  await lib.downloadAll(album.value.tracks, (cur, tot) => { batchStep.value = { cur, total: tot } }, batchAbort.signal)
  const aborted = batchAbort.signal.aborted
  batchStep.value = null
  batchAbort = null
  if (!aborted) toast(`专辑离线缓存完成（${total} 首）`)
}
onBeforeUnmount(() => batchAbort?.abort())
</script>

<template>
  <div class="page">
    <button class="back" @click="$router.back()"><Icon name="back" :size="22" />返回</button>
    <template v-if="album">
      <div class="ahead">
        <Artwork :src="album.cover" class="acover" :radius="14" />
        <div class="ainfo">
          <div class="abadge">{{ album.tracks.length > 1 ? '专辑 / 合辑' : '单曲 EP' }}</div>
          <h2>{{ album.name }}</h2>
          <RouterLink class="aartist" :to="{ name: 'artist', params: { name: album.artist } }">{{ album.artist }}</RouterLink>
          <div class="ameta">
            <span>{{ album.tracks.length }} 首歌曲</span>
            <span v-if="lyricsCount">· {{ lyricsCount }} 首含歌词</span>
            <span v-if="releaseYear">· 发行于 {{ releaseYear }}</span>
          </div>
          <div class="actions">
            <button class="btn primary" @click="player.playList(album.tracks, 0, { shuffle: false })"><Icon name="play" :size="18" />播放</button>
            <button class="btn" @click="player.playList(album.tracks, 0, { shuffle: true })"><Icon name="shuffle" :size="18" />随机</button>
            <button class="btn" @click="enqueueAlbum"><Icon name="queue" :size="18" />加入队列</button>
            <button class="btn" @click="toggleFavAlbum"><Icon :name="allFav ? 'heartFill' : 'heart'" :size="18" />{{ allFav ? '已收藏' : '收藏' }}</button>
            <button v-if="hasOnline" class="btn" @click="cacheAlbum">
              <Icon :name="batchStep ? 'close' : uncachedCount ? 'download' : 'downloaded'" :size="18" />
              <span v-if="batchStep">缓存 {{ batchStep.cur }}/{{ batchStep.total }}</span>
              <span v-else>{{ uncachedCount ? '离线缓存' : '已离线' }}</span>
            </button>
          </div>
        </div>
      </div>

      <TrackRow v-for="(t, i) in album.tracks" :key="t.id" :track="t" :list="album.tracks" :index="i" number />
      <p class="foot">共 {{ album.tracks.length }} 首歌曲 · 星音电台曲库</p>

      <section v-if="moreByArtist.length">
        <h3 class="sec">{{ album.artist }} 的更多作品</h3>
        <div class="shelf">
          <RouterLink v-for="a in moreByArtist" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
            <Artwork :src="a.cover" />
            <div class="ct">{{ a.name }}</div>
            <div class="cs">{{ a.tracks.length }} 首</div>
          </RouterLink>
        </div>
      </section>
    </template>
    <p v-else class="foot">未找到专辑</p>
  </div>
</template>

<style scoped>
.ahead {
  display: flex;
  align-items: flex-end;
  gap: 24px;
  margin: 10px 0 22px;
}
.acover { width: 220px; flex: none; box-shadow: 0 16px 38px rgba(0, 0, 0, .24); }
.ainfo { flex: 1; min-width: 0; }
.abadge {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 3px 9px;
  border-radius: 999px;
  margin-bottom: 8px;
}
.ahead h2 { margin: 0; font-size: 26px; line-height: 1.25; }
.aartist { display: inline-block; color: var(--accent); font-size: 19px; font-weight: 600; margin: 6px 0; text-decoration: none; }
.aartist:hover { text-decoration: underline; }
.ameta { font-size: 13px; color: var(--label-2); margin-bottom: 16px; display: flex; flex-wrap: wrap; gap: 6px; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
.actions .btn { padding: 10px 14px; font-size: 14px; }
.btn.primary { background: var(--accent); color: #fff; }
.foot { color: var(--label-2); font-size: 13px; padding: 14px 0; }
@media (max-width: 680px) {
  .ahead { flex-direction: column; align-items: center; text-align: center; gap: 14px; }
  .acover { width: 62%; max-width: 240px; }
  .ameta, .actions { justify-content: center; }
}
</style>
