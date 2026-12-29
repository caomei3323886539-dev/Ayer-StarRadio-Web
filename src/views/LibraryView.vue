<script setup lang="ts">
import { useLibrary } from '../stores/library'
import { toast } from '../ui'
import Artwork from '../components/Artwork.vue'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const links = [
  { to: '/collection/playlists', label: '歌单', icon: 'list' },
  { to: '/collection/artists', label: '艺人', icon: 'artist' },
  { to: '/collection/albums', label: '专辑', icon: 'note' },
  { to: '/collection/songs', label: '歌曲', icon: 'note' },
  { to: '/collection/favorites', label: '喜爱', icon: 'heart' },
  { to: '/collection/offline', label: '已下载', icon: 'downloaded' },
  { to: '/collection/local', label: '本机音乐', icon: 'folder' },
  { to: '/collection/recents', label: '最近播放', icon: 'clock' },
  { to: '/stats', label: '播放统计', icon: 'sliders' },
]
function newPl() {
  const n = prompt('新歌单名称')
  if (n) { lib.createPlaylist(n); toast('已创建歌单') }
}
async function quickImport(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files?.length) return
  const count = await lib.importLocal([...files])
  toast(count ? `已导入 ${count} 首本机音乐` : '未识别到音频文件')
}
</script>

<template>
  <div class="page">
    <header class="large-title">
      <h1>资料库</h1>
      <div class="head-btns">
        <label class="pill-btn" title="导入手机或电脑本地音乐">
          <Icon name="folder" :size="18" />导入音乐
          <input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus,.lrc" hidden @change="quickImport" />
        </label>
        <button class="icon-btn accent" aria-label="新建歌单" title="新建歌单" @click="newPl"><Icon name="plus" /></button>
      </div>
    </header>

    <div class="list">
      <RouterLink v-for="l in links" :key="l.to" :to="l.to" class="li">
        <Icon :name="l.icon" :size="22" class="accent" />
        <span>{{ l.label }}</span>
        <small v-if="l.to === '/collection/offline' && lib.offlineIds.length" class="cnt">{{ lib.offlineIds.length }}</small>
        <small v-else-if="l.to === '/collection/local' && lib.localTracks.length" class="cnt">{{ lib.localTracks.length }}</small>
        <Icon name="chevronRight" :size="18" class="chev" />
      </RouterLink>
    </div>

    <h3 class="sec">我的歌单</h3>
    <div class="grid2">
      <RouterLink v-for="p in lib.playlists" :key="p.id" class="card" :to="`/collection/playlist/${p.id}`">
        <Artwork :src="lib.get(p.trackIds[0])?.coverUrl ?? null" /><div class="ct">{{ p.name }}</div><div class="cs">{{ p.trackIds.length }} 首</div>
      </RouterLink>
      <button class="card" @click="newPl">
        <div class="addtile"><Icon name="plus" :size="36" /></div>
        <div class="ct">新建歌单</div>
      </button>
    </div>
  </div>
</template>

<style scoped>
.accent { color: var(--accent); }
.head-btns { display: flex; align-items: center; gap: 8px; }
.pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--fill);
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.list { border-top: .5px solid var(--sep); }
.li { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-bottom: .5px solid var(--sep); font-size: 19px; color: var(--label); text-decoration: none; }
.li span { flex: 1; }
.cnt { font-size: 14px; color: var(--label-2); font-variant-numeric: tabular-nums; }
.chev { color: var(--label-3); }
.addtile { aspect-ratio: 1; border-radius: 8px; background: var(--fill); display: grid; place-items: center; color: var(--accent); }
</style>
