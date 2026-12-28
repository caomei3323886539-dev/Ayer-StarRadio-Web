<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibrary } from '../stores/library'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
import Icon from '../components/Icon.vue'
const lib = useLibrary()
const q = ref('')
const norm = (s: string) => s.toLowerCase().normalize('NFKC')
const results = computed(() => {
  const k = norm(q.value.trim())
  if (!k) return []
  return lib.tracks.filter((t) => norm(`${t.title} ${t.artist} ${t.album} ${t.lyrics}`).includes(k))
})
const albums = computed(() => { const k = norm(q.value.trim()); return k ? lib.albums.filter((a) => norm(a.name).includes(k)) : [] })
</script>

<template>
  <div class="page">
    <header class="large-title"><h1>搜索</h1></header>
    <label class="searchbar"><Icon name="search" :size="18" /><input v-model="q" placeholder="歌曲、艺人、专辑、歌词" type="search" autofocus /></label>
    <template v-if="q.trim()">
      <template v-if="albums.length">
        <h3 class="sec">专辑</h3>
        <div class="shelf">
          <RouterLink v-for="a in albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }"><Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div></RouterLink>
        </div>
      </template>
      <h3 class="sec">歌曲</h3>
      <TrackRow v-for="(t, i) in results" :key="t.id" :track="t" :list="results" :index="i" />
      <p v-if="!results.length" class="empty">没有找到「{{ q }}」相关结果</p>
    </template>
    <template v-else>
      <h3 class="sec">浏览全部</h3>
      <div class="grid2">
        <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }"><Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div></RouterLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.searchbar { display: flex; align-items: center; gap: 8px; background: var(--fill); border-radius: 10px; padding: 8px 10px; color: var(--label-2); position: sticky; top: calc(env(safe-area-inset-top) + 6px); z-index: 5; backdrop-filter: blur(20px); }
.searchbar input { flex: 1; border: 0; background: transparent; font: inherit; font-size: 17px; color: var(--label); outline: none; }
.empty { text-align: center; color: var(--label-2); padding: 30px; }
</style>
