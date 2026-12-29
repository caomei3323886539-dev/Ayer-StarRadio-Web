<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { useSettings } from '../stores/settings'
import { trackMenu } from '../actions'
import { ui } from '../ui'
import Artwork from '../components/Artwork.vue'
import CharacterBanner from '../components/CharacterBanner.vue'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const player = usePlayer()
const settings = useSettings()

const latest = computed(() => [...lib.tracks].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 10))
const recent = computed(() => lib.pick(lib.recents).slice(0, 10))
const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 6 ? '星夜静谧' : h < 12 ? '早上好' : h < 18 ? '下午好' : '晚上好'
})
</script>

<template>
  <div class="page">
    <header class="large-title">
      <div>
        <div class="eyebrow">{{ greeting }} · {{ settings.currentSkin.name }}</div>
        <h1>现在就听</h1>
      </div>
      <div class="head-actions">
        <button
          v-if="player.current"
          class="pill-head"
          aria-label="进入沉浸式歌词模式"
          @click="ui.immersiveLyrics = true"
        >
          <Icon name="lyrics" :size="16" /><span>沉浸歌词</span>
        </button>
        <RouterLink to="/settings" class="avatar" aria-label="设置与角色皮肤">
          <Icon name="gear" :size="20" />
        </RouterLink>
      </div>
    </header>

    <button v-if="lib.newIds.length" class="new-pill glass" @click="$router.push('/collection/new')">
      ✨ 发现 {{ lib.newIds.length }} 首新歌上架 · 点击试听
    </button>

    <div v-if="lib.loading && !lib.allTracks.length" class="state">正在同步星音曲库…</div>
    <div v-else-if="lib.error && !lib.allTracks.length" class="state">
      曲库加载失败：{{ lib.error }}<br />
      <button class="btn" @click="lib.refresh({ notify: true })">重试</button>
      <RouterLink to="/collection/local" class="btn" style="margin-left:8px;text-decoration:none">导入本地音乐</RouterLink>
    </div>

    <template v-else>
      <!-- 角色主题横幅 -->
      <CharacterBanner />

      <!-- 快捷入口四宫格 -->
      <section class="quick-grid" aria-label="快捷入口">
        <RouterLink to="/collection/favorites" class="qcard">
          <span class="qic" style="--qbg: linear-gradient(135deg, #ff375f, #ff6482)"><Icon name="heartFill" :size="18" /></span>
          <div class="qm"><b>喜爱歌曲</b><small>{{ lib.favorites.length }} 首</small></div>
        </RouterLink>
        <RouterLink to="/collection/offline" class="qcard">
          <span class="qic" style="--qbg: linear-gradient(135deg, #30b0c7, #34c759)"><Icon name="downloaded" :size="18" /></span>
          <div class="qm"><b>离线已下载</b><small>{{ lib.offlineIds.length }} 首</small></div>
        </RouterLink>
        <RouterLink to="/collection/local" class="qcard">
          <span class="qic" style="--qbg: linear-gradient(135deg, #5e5ce6, #bf5af2)"><Icon name="folder" :size="18" /></span>
          <div class="qm"><b>本机音乐</b><small>{{ lib.localTracks.length }} 首</small></div>
        </RouterLink>
        <RouterLink to="/collection/playlists" class="qcard">
          <span class="qic" style="--qbg: linear-gradient(135deg, #ff9f0a, #ff375f)"><Icon name="list" :size="18" /></span>
          <div class="qm"><b>我的歌单</b><small>{{ lib.playlists.length }} 个</small></div>
        </RouterLink>
      </section>

      <!-- 最近播放 -->
      <section v-if="recent.length">
        <RouterLink to="/collection/recents" class="sec-link">
          <h3 class="sec">最近播放 <Icon name="chevronRight" :size="18" /></h3>
        </RouterLink>
        <div class="shelf">
          <button
            v-for="t in recent"
            :key="t.id"
            class="card media-card"
            @click="player.playList(recent, recent.indexOf(t))"
            @contextmenu.prevent="trackMenu(t, { event: $event })"
          >
            <div class="art-box">
              <Artwork :src="t.coverUrl" />
              <span class="play-badge" aria-hidden="true"><Icon name="play" :size="16" /></span>
            </div>
            <div class="ct">{{ t.title }}</div>
            <div class="cs">{{ t.artist }}</div>
          </button>
        </div>
      </section>

      <!-- 最新上架 -->
      <section v-if="latest.length">
        <div class="sec-head">
          <h3 class="sec">最新上架</h3>
          <RouterLink to="/collection/songs" class="sec-more">全部歌曲</RouterLink>
        </div>
        <div class="shelf">
          <button
            v-for="(t, i) in latest"
            :key="t.id"
            class="card media-card"
            @click="player.playList(latest, i)"
            @contextmenu.prevent="trackMenu(t, { event: $event })"
          >
            <div class="art-box">
              <Artwork :src="t.coverUrl" />
              <span class="play-badge" aria-hidden="true"><Icon name="play" :size="16" /></span>
            </div>
            <div class="ct">{{ t.title }}</div>
            <div class="cs">{{ t.album || t.artist }}</div>
          </button>
        </div>
      </section>

      <!-- 专辑与单曲 -->
      <section v-if="lib.albums.length">
        <RouterLink to="/collection/albums" class="sec-link">
          <h3 class="sec">专辑与单曲 <Icon name="chevronRight" :size="18" /></h3>
        </RouterLink>
        <div class="shelf">
          <RouterLink v-for="a in lib.albums" :key="a.name" class="card media-card" :to="{ name: 'album', params: { name: a.name } }">
            <Artwork :src="a.cover" />
            <div class="ct">{{ a.name }}</div>
            <div class="cs">{{ a.artist }} · {{ a.tracks.length }} 首</div>
          </RouterLink>
        </div>
      </section>

      <!-- 艺人 -->
      <section v-if="lib.artists.length">
        <RouterLink to="/collection/artists" class="sec-link">
          <h3 class="sec">艾耶尔艺人 <Icon name="chevronRight" :size="18" /></h3>
        </RouterLink>
        <div class="shelf">
          <RouterLink v-for="ar in lib.artists" :key="ar.name" class="card artist-c media-card" :to="{ name: 'artist', params: { name: ar.name } }">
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
.head-actions { display: flex; align-items: center; gap: 8px; }
.pill-head {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
}
.avatar { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--fill); color: var(--accent); }
.eyebrow { font-size: 12px; font-weight: 700; color: var(--label-2); letter-spacing: .04em; text-transform: uppercase; margin-bottom: 2px; }
.new-pill { display: inline-block; margin: 0 0 14px; padding: 9px 16px; border-radius: 999px; color: var(--accent); font-weight: 600; font-size: 14px; }

.quick-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}
@media (max-width: 720px) {
  .quick-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
}
.qcard {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border-radius: 14px;
  background: var(--bg-card);
  box-shadow: 0 0 0 .5px var(--sep);
  text-decoration: none;
  transition: transform .2s ease, background .2s ease;
}
.qcard:hover { transform: translateY(-2px); background: var(--fill); }
.qic {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--qbg);
  color: #fff;
  display: grid;
  place-items: center;
  flex: none;
  box-shadow: 0 4px 12px rgba(0, 0, 0, .14);
}
.qm { min-width: 0; }
.qm b { display: block; font-size: 14px; color: var(--label); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qm small { display: block; font-size: 12px; color: var(--label-2); margin-top: 1px; }

.sec-head { display: flex; align-items: baseline; justify-content: space-between; }
.sec-more { font-size: 14px; font-weight: 600; color: var(--accent); text-decoration: none; }
.sec-link { text-decoration: none; display: inline-block; }

.media-card { transition: transform .22s cubic-bezier(.22, 1, .36, 1); }
.media-card:hover { transform: translateY(-3px); }
.art-box { position: relative; }
.play-badge {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgba(255, 255, 255, .92);
  color: #111;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 14px rgba(0, 0, 0, .28);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity .2s ease, transform .2s ease;
}
.media-card:hover .play-badge, .media-card:focus-visible .play-badge {
  opacity: 1;
  transform: translateY(0);
}
.artist-c { text-align: center; }
.round-art { border-radius: 50% !important; }
.state { padding: 40px 0; text-align: center; color: var(--label-2); line-height: 2; }
</style>
