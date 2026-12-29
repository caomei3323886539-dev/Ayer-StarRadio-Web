<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useLibrary } from '../stores/library'
import type { Track } from '../lib/catalog'
import Artwork from '../components/Artwork.vue'
import TrackRow from '../components/TrackRow.vue'
import Icon from '../components/Icon.vue'

type SearchCategory = 'all' | 'songs' | 'albums' | 'artists' | 'lyrics'

const route = useRoute()
const lib = useLibrary()
const q = ref(String(route.query.q || ''))
const category = ref<SearchCategory>('all')

watch(
  () => route.query.q,
  (v) => {
    if (typeof v === 'string') {
      q.value = v
      if (v.trim()) lib.addSearchHistory(v)
    }
  },
)

const norm = (s: string) => s.toLowerCase().normalize('NFKC')
const key = computed(() => norm(q.value.trim()))

function extractLyricSnippet(track: Track, keyword: string): string {
  if (!track.lyrics || !keyword) return ''
  for (const raw of track.lyrics.split(/\r?\n/)) {
    const clean = raw.replace(/\[[^\]]+\]/g, '').trim()
    if (clean && norm(clean).includes(keyword)) return clean
  }
  return ''
}

const songResults = computed(() => {
  if (!key.value) return []
  return lib.allTracks.filter((t) => norm(`${t.title} ${t.artist} ${t.album}`).includes(key.value))
})

const lyricResults = computed(() => {
  if (!key.value) return []
  return lib.allTracks
    .map((track) => ({ track, snippet: extractLyricSnippet(track, key.value) }))
    .filter((x) => Boolean(x.snippet))
})

const allTrackResults = computed(() => {
  if (!key.value) return []
  const seen = new Set<string>()
  const out: { track: Track; snippet?: string }[] = []
  for (const t of songResults.value) {
    seen.add(t.id)
    out.push({ track: t, snippet: extractLyricSnippet(t, key.value) || undefined })
  }
  for (const item of lyricResults.value) {
    if (!seen.has(item.track.id)) {
      seen.add(item.track.id)
      out.push(item)
    }
  }
  return out
})

const artists = computed(() => (key.value ? lib.artists.filter((a) => norm(a.name).includes(key.value)) : []))
const albums = computed(() => (key.value ? lib.albums.filter((a) => norm(`${a.name} ${a.artist}`).includes(key.value)) : []))

const shownSongs = computed(() => {
  if (category.value === 'lyrics') return lyricResults.value
  if (category.value === 'songs') return songResults.value.map((track) => ({ track, snippet: undefined }))
  if (category.value === 'all') return allTrackResults.value
  return []
})
const shownSongList = computed(() => shownSongs.value.map((x) => x.track))

const categories: { id: SearchCategory; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'songs', label: '歌曲' },
  { id: 'albums', label: '专辑' },
  { id: 'artists', label: '艺人' },
  { id: 'lyrics', label: '歌词' },
]

function commitSearch() {
  if (q.value.trim()) lib.addSearchHistory(q.value)
}
function pickHistory(term: string) {
  q.value = term
  lib.addSearchHistory(term)
}
</script>

<template>
  <div class="page">
    <header class="large-title"><h1>搜索</h1></header>

    <form class="searchbar" role="search" @submit.prevent="commitSearch">
      <Icon name="search" :size="18" />
      <input
        v-model="q"
        placeholder="歌曲、艺人、专辑、歌词"
        type="search"
        aria-label="搜索歌曲、艺人、专辑或歌词"
        @blur="commitSearch"
      />
      <button v-if="q" type="button" class="clr" aria-label="清除搜索" @click="q = ''">
        <Icon name="close" :size="16" />
      </button>
    </form>

    <!-- 分类搜索标签 -->
    <div v-if="key" class="cat-bar" role="tablist" aria-label="搜索分类">
      <button
        v-for="c in categories"
        :key="c.id"
        role="tab"
        :aria-selected="category === c.id"
        class="cat-pill"
        :class="{ on: category === c.id }"
        @click="category = c.id"
      >
        {{ c.label }}
      </button>
    </div>

    <template v-if="key">
      <template v-if="(category === 'all' || category === 'artists') && artists.length">
        <h3 class="sec">艺人 ({{ artists.length }})</h3>
        <div class="shelf">
          <RouterLink v-for="ar in artists" :key="ar.name" class="card artist-c" :to="{ name: 'artist', params: { name: ar.name } }" @click="commitSearch">
            <Artwork :src="ar.cover" :radius="999" class="round-art" />
            <div class="ct">{{ ar.name }}</div>
            <div class="cs">{{ ar.tracks.length }} 首</div>
          </RouterLink>
        </div>
      </template>

      <template v-if="(category === 'all' || category === 'albums') && albums.length">
        <h3 class="sec">专辑 ({{ albums.length }})</h3>
        <div class="shelf">
          <RouterLink v-for="a in albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }" @click="commitSearch">
            <Artwork :src="a.cover" />
            <div class="ct">{{ a.name }}</div>
            <div class="cs">{{ a.artist }}</div>
          </RouterLink>
        </div>
      </template>

      <template v-if="(category === 'all' || category === 'songs' || category === 'lyrics') && shownSongs.length">
        <h3 class="sec">{{ category === 'lyrics' ? '歌词匹配' : '歌曲' }} ({{ shownSongs.length }})</h3>
        <div @click="commitSearch">
          <TrackRow
            v-for="(item, i) in shownSongs"
            :key="item.track.id"
            :track="item.track"
            :list="shownSongList"
            :index="i"
            :snippet="item.snippet"
          />
        </div>
      </template>

      <p
        v-if="
          !shownSongs.length &&
          !(category !== 'songs' && category !== 'lyrics' && (artists.length || albums.length))
        "
        class="empty"
      >
        没有找到与「{{ q }}」相关的{{ categories.find((c) => c.id === category)?.label }}结果
      </p>
    </template>

    <template v-else>
      <!-- 搜索历史 -->
      <section v-if="lib.searchHistory.length" class="hist-sec" aria-label="最近搜索">
        <div class="hist-head">
          <h3 class="sec" style="margin:0">最近搜索</h3>
          <button class="hist-clr" @click="lib.clearSearchHistory()">清空</button>
        </div>
        <div class="hist-chips">
          <div v-for="term in lib.searchHistory" :key="term" class="hchip">
            <button class="hchip-txt" @click="pickHistory(term)">{{ term }}</button>
            <button class="hchip-del" :aria-label="`删除搜索历史 ${term}`" @click="lib.removeSearchHistory(term)">×</button>
          </div>
        </div>
      </section>

      <h3 class="sec">艺人</h3>
      <div class="shelf">
        <RouterLink v-for="ar in lib.artists" :key="ar.name" class="card artist-c" :to="{ name: 'artist', params: { name: ar.name } }">
          <Artwork :src="ar.cover" :radius="999" class="round-art" />
          <div class="ct">{{ ar.name }}</div>
          <div class="cs">{{ ar.tracks.length }} 首</div>
        </RouterLink>
      </div>
      <h3 class="sec">浏览专辑</h3>
      <div class="grid2">
        <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
          <Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div><div class="cs">{{ a.artist }}</div>
        </RouterLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.searchbar { display: flex; align-items: center; gap: 8px; background: var(--fill); border-radius: 11px; padding: 9px 12px; color: var(--label-2); position: sticky; top: calc(env(safe-area-inset-top) + 6px); z-index: 5; backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); }
.searchbar input { flex: 1; border: 0; background: transparent; font: inherit; font-size: 16px; color: var(--label); outline: none; }
.clr { color: var(--label-2); display: grid; place-items: center; padding: 2px; }
.cat-bar { display: flex; gap: 8px; margin-top: 12px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
.cat-bar::-webkit-scrollbar { display: none; }
.cat-pill { padding: 6px 14px; border-radius: 999px; background: var(--fill); color: var(--label-2); font-size: 13px; font-weight: 600; white-space: nowrap; }
.cat-pill.on { background: var(--accent); color: #fff; }
.hist-sec { margin-top: 18px; }
.hist-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.hist-clr { color: var(--accent); font-size: 14px; font-weight: 600; }
.hist-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.hchip { display: inline-flex; align-items: center; border-radius: 999px; background: var(--bg-card); box-shadow: 0 0 0 .5px var(--sep); overflow: hidden; }
.hchip-txt { padding: 6px 10px 6px 13px; font-size: 13px; color: var(--label); }
.hchip-del { padding: 6px 10px 6px 4px; font-size: 14px; color: var(--label-2); }
.hchip-del:hover { color: #ff3b30; }
.artist-c { text-align: center; }
.round-art { border-radius: 50% !important; }
.empty { text-align: center; color: var(--label-2); padding: 30px; }
</style>
