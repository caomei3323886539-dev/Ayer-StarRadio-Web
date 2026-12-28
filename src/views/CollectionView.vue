<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { openSheet } from '../ui'
import type { Track } from '../lib/catalog'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
import Icon from '../components/Icon.vue'

const route = useRoute()
const router = useRouter()
const lib = useLibrary()
const player = usePlayer()
const sort = ref<'default' | 'title' | 'artist'>((localStorage.getItem('ayer:sort') as 'default') || 'default')

const kind = computed(() => route.params.kind as string)
const playlist = computed(() => lib.playlists.find((p) => p.id === route.params.id))
const title = computed(() => ({ songs: '歌曲', favorites: '喜爱', recents: '最近播放', albums: '专辑', playlists: '歌单', new: '新歌上架' } as Record<string, string>)[kind.value] ?? playlist.value?.name ?? '')
const list = computed<Track[]>(() => {
  let l: Track[] = []
  if (kind.value === 'songs') l = lib.tracks
  else if (kind.value === 'favorites') l = lib.pick(lib.favorites)
  else if (kind.value === 'recents') return lib.pick(lib.recents)
  else if (kind.value === 'new') l = lib.pick(lib.newIds)
  else if (kind.value === 'playlist') return playlist.value ? lib.pick(playlist.value.trackIds) : []
  if (sort.value === 'title') l = [...l].sort((a, b) => a.title.localeCompare(b.title, 'zh'))
  if (sort.value === 'artist') l = [...l].sort((a, b) => a.artist.localeCompare(b.artist, 'zh'))
  return l
})
function sortSheet() {
  const o: [string, typeof sort.value][] = [['默认', 'default'], ['歌名 A–Z', 'title'], ['艺人', 'artist']]
  openSheet({ title: '排序方式', actions: o.map(([l, v]) => ({ label: l + (sort.value === v ? '  ✓' : ''), run: () => { sort.value = v; localStorage.setItem('ayer:sort', v) } })) })
}
function plMenu() {
  const p = playlist.value!
  openSheet({ title: p.name, actions: [
    { label: '重命名', run: () => { const n = prompt('歌单名称', p.name); if (n) lib.renamePlaylist(p.id, n) } },
    { label: '删除歌单', danger: true, run: () => { if (confirm(`删除「${p.name}」？`)) { lib.deletePlaylist(p.id); router.back() } } },
  ] })
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <button class="back" @click="$router.back()"><Icon name="back" :size="22" />资料库</button>
      <button v-if="kind === 'playlist' && playlist" class="icon-btn accent" @click="plMenu"><Icon name="more" /></button>
      <button v-else-if="['songs', 'favorites', 'new'].includes(kind)" class="link" @click="sortSheet">排序</button>
    </div>
    <h1 class="h1">{{ title }}</h1>

    <div v-if="kind === 'albums'" class="grid2">
      <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }"><Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div><div class="cs">{{ a.artist }}</div></RouterLink>
    </div>
    <div v-else-if="kind === 'playlists'" class="grid2">
      <RouterLink v-for="p in lib.playlists" :key="p.id" class="card" :to="`/collection/playlist/${p.id}`"><Artwork :src="lib.get(p.trackIds[0])?.coverUrl ?? null" /><div class="ct">{{ p.name }}</div><div class="cs">{{ p.trackIds.length }} 首</div></RouterLink>
      <p v-if="!lib.playlists.length" class="empty">还没有歌单，在资料库右上角新建</p>
    </div>
    <template v-else>
      <div v-if="list.length" class="actions">
        <button class="btn" @click="player.playList(list, 0, { shuffle: false })"><Icon name="play" :size="18" />播放</button>
        <button class="btn" @click="player.playList(list, 0, { shuffle: true })"><Icon name="shuffle" :size="18" />随机播放</button>
      </div>
      <TrackRow v-for="(t, i) in list" :key="t.id" :track="t" :list="list" :index="i" :playlist-id="playlist?.id" />
      <p v-if="!list.length" class="empty">这里还空空如也</p>
      <button v-if="kind === 'new' && list.length" class="btn wide" @click="lib.dismissNew()">全部标记为已读</button>
    </template>
  </div>
</template>

<style scoped>
.topbar { display: flex; justify-content: space-between; align-items: center; }
.accent, .link { color: var(--accent); font-size: 17px; }
.h1 { font-size: 34px; margin: 4px 0 16px; }
.actions { display: flex; gap: 12px; margin-bottom: 12px; } .actions .btn { flex: 1; }
.empty { text-align: center; color: var(--label-2); padding: 40px 0; grid-column: 1/-1; }
.wide { width: 100%; margin-top: 16px; }
</style>
