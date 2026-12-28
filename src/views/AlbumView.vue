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
        <Artwork :src="album.cover" class="acover" :radius="12" />
        <h2>{{ album.name }}</h2>
        <RouterLink class="aartist" :to="{ name: 'artist', params: { name: album.artist } }">{{ album.artist }}</RouterLink>
        <div class="actions">
          <button class="btn" @click="player.playList(album.tracks, 0, { shuffle: false })"><Icon name="play" :size="18" />播放</button>
          <button class="btn" @click="player.playList(album.tracks, 0, { shuffle: true })"><Icon name="shuffle" :size="18" />随机播放</button>
          <button v-if="hasOnline" class="btn" @click="cacheAlbum">
            <Icon :name="batchStep ? 'close' : uncachedCount ? 'download' : 'downloaded'" :size="18" />
            <span v-if="batchStep">缓存 {{ batchStep.cur }}/{{ batchStep.total }}</span>
            <span v-else>{{ uncachedCount ? '离线缓存' : '已离线' }}</span>
          </button>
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
.acover { width: 62%; max-width: 260px; margin: 8px auto 16px; box-shadow: 0 12px 30px #0003; }
.ahead h2 { margin: 0; font-size: 22px; }
.aartist { display: inline-block; color: var(--accent); font-size: 19px; margin: 4px 0 16px; text-decoration: none; }
.aartist:hover { text-decoration: underline; }
.actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; max-width: 560px; margin: 0 auto; }
.actions .btn { flex: 1; min-width: 110px; }
.foot { color: var(--label-2); font-size: 14px; padding: 12px 0; }
</style>
