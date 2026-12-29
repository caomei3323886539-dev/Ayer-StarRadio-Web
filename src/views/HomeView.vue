<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { trackMenu } from '../actions'
import Artwork from '../components/Artwork.vue'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const player = usePlayer()
const hero = computed(() => lib.allTracks[0])
const latest = computed(() => [...lib.tracks].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 10))
const recent = computed(() => lib.pick(lib.recents).slice(0, 10))
const greeting = computed(() => { const h = new Date().getHours(); return h < 6 ? '夜深了' : h < 12 ? '早上好' : h < 18 ? '下午好' : '晚上好' })
</script>

<template>
  <div class="page">
    <header class="large-title">
      <div><div class="eyebrow">{{ greeting }}</div><h1>主页</h1></div>
      <RouterLink to="/settings" class="avatar" aria-label="设置"><Icon name="gear" :size="20" /></RouterLink>
    </header>

    <button v-if="lib.newIds.length" class="new-pill glass" @click="$router.push('/collection/new')">✨ 发现 {{ lib.newIds.length }} 首新歌上架</button>

    <div v-if="lib.loading && !lib.allTracks.length" class="state">正在同步星音曲库…</div>
    <div v-else-if="lib.error && !lib.allTracks.length" class="state">
      曲库加载失败：{{ lib.error }}<br />
      <button class="btn" @click="lib.refresh()">重试</button>
      <RouterLink to="/collection/local" class="btn" style="margin-left:8px;text-decoration:none">导入本地音乐</RouterLink>
    </div>

    <template v-if="hero">
      <section class="hero" role="button" tabindex="0" aria-label="随机播放艾耶尔大陆电台" @click="player.playList(lib.allTracks, 0, { shuffle: true })" @keydown.enter.prevent="player.playList(lib.allTracks, 0, { shuffle: true })">
        <Artwork :src="hero.coverUrl" class="hero-art" :radius="14" />
        <div class="hero-txt">
          <div class="eyebrow light">星音电台 · 精选</div>
          <h2>艾耶尔大陆电台</h2>
          <p>{{ lib.allTracks.length }} 首曲目 · 随机播放</p>
        </div>
        <span class="hero-play" aria-hidden="true"><Icon name="play" :size="22" /></span>
      </section>

      <section v-if="recent.length">
        <RouterLink to="/collection/recents" class="sec-link"><h3 class="sec">最近播放 <Icon name="chevronRight" :size="18" /></h3></RouterLink>
        <div class="shelf">
          <button v-for="t in recent" :key="t.id" class="card" @click="player.playList(recent, recent.indexOf(t))" @contextmenu.prevent="trackMenu(t, { event: $event })">
            <Artwork :src="t.coverUrl" /><div class="ct">{{ t.title }}</div><div class="cs">{{ t.artist }}</div>
          </button>
        </div>
      </section>

      <section v-if="latest.length">
        <h3 class="sec">最新上架</h3>
        <div class="shelf">
          <button v-for="(t, i) in latest" :key="t.id" class="card" @click="player.playList(latest, i)" @contextmenu.prevent="trackMenu(t, { event: $event })">
            <Artwork :src="t.coverUrl" /><div class="ct">{{ t.title }}</div><div class="cs">{{ t.album || t.artist }}</div>
          </button>
        </div>
      </section>

      <section>
        <h3 class="sec">专辑与单曲</h3>
        <div class="shelf">
          <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
            <Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div><div class="cs">{{ a.artist }}</div>
          </RouterLink>
        </div>
      </section>

      <section v-if="lib.artists.length">
        <RouterLink to="/collection/artists" class="sec-link"><h3 class="sec">艺人 <Icon name="chevronRight" :size="18" /></h3></RouterLink>
        <div class="shelf">
          <RouterLink v-for="ar in lib.artists" :key="ar.name" class="card artist-c" :to="{ name: 'artist', params: { name: ar.name } }">
            <Artwork :src="ar.cover" :radius="999" class="round-art" />
            <div class="ct">{{ ar.name }}</div>
            <div class="cs">{{ ar.tracks.length }} 首</div>
          </RouterLink>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: var(--accent); }
.eyebrow { font-size: 13px; font-weight: 600; color: var(--label-2); text-transform: uppercase; }
.eyebrow.light { color: #fffc; }
.hero { position: relative; border-radius: 14px; overflow: hidden; cursor: pointer; margin-bottom: 8px; box-shadow: 0 10px 30px #0002; max-height: 320px; }
.hero-art { width: 100%; aspect-ratio: 16/9 !important; max-height: 320px; }
@media (max-width: 600px) { .hero-art { aspect-ratio: 4/3 !important; } }
.hero-txt { position: absolute; left: 0; right: 0; bottom: 0; padding: 60px 18px 18px; color: #fff; background: linear-gradient(transparent, #000b); }
.hero-txt h2 { margin: 4px 0; font-size: 24px; } .hero-txt p { margin: 0; color: #fffc; font-size: 14px; }
.hero-play { position: absolute; right: 16px; bottom: 18px; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: #000; box-shadow: 0 4px 12px #0004; }
.new-pill { display: block; margin: 0 0 16px; padding: 10px 16px; border-radius: 999px; color: var(--accent); font-weight: 600; }
.sec-link { text-decoration: none; display: inline-block; }
.artist-c { text-align: center; }
.round-art { border-radius: 50% !important; }
.state { padding: 40px 0; text-align: center; color: var(--label-2); line-height: 2; }
</style>
