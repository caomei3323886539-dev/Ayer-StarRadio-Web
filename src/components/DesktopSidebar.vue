<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLibrary } from '../stores/library'
import { playlistMenu } from '../actions'
import { canInstallPwa, isIosBrowser, isPwaInstalled, promptPwaInstall } from '../lib/pwa'
import { toast, ui } from '../ui'
import Icon from './Icon.vue'

const router = useRouter()
const lib = useLibrary()
const quickQ = ref('')

const mainNav = [
  { to: '/', label: '主页', icon: 'home', exact: true },
  { to: '/browse', label: '浏览', icon: 'grid' },
  { to: '/search', label: '搜索', icon: 'search' },
]

const libNav = [
  { to: '/collection/recents', label: '最近播放', icon: 'clock' },
  { to: '/collection/artists', label: '艺人', icon: 'artist' },
  { to: '/collection/albums', label: '专辑', icon: 'note' },
  { to: '/collection/songs', label: '歌曲', icon: 'note' },
  { to: '/collection/favorites', label: '喜爱', icon: 'heart' },
  { to: '/collection/offline', label: '已下载', icon: 'downloaded' },
  { to: '/collection/local', label: '本机音乐', icon: 'folder' },
  { to: '/stats', label: '播放统计', icon: 'sliders' },
]

function submitSearch() {
  const q = quickQ.value.trim()
  void router.push(q ? { path: '/search', query: { q } } : { path: '/search' })
}

function newPl() {
  const n = prompt('新歌单名称')
  if (n) { lib.createPlaylist(n); toast('已创建歌单') }
}

async function quickImport(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files?.length) return
  const n = await lib.importLocal([...files])
  toast(n ? `已导入 ${n} 首本机音乐` : '未识别到音频文件')
}
</script>

<template>
  <aside class="sidebar glass" aria-label="主导航">
    <RouterLink to="/" class="brand">
      <img :src="'./icon.svg'" alt="" class="brand-icon" />
      <div>
        <div class="brand-name">星音电台</div>
        <div class="brand-sub">Ayer StarRadio</div>
      </div>
    </RouterLink>

    <form class="side-search" role="search" @submit.prevent="submitSearch">
      <Icon name="search" :size="15" class="ss-ic" />
      <input
        id="sidebar-search-input"
        v-model="quickQ"
        type="search"
        placeholder="搜索 ( / )"
        aria-label="快捷搜索曲库"
      />
    </form>

    <nav class="nav-scroll" aria-label="站点导航">
      <div class="nav-sec">
        <RouterLink
          v-for="item in mainNav"
          :key="item.to"
          :to="item.to"
          class="slink"
          :class="{ exact: item.exact }"
        >
          <Icon :name="item.icon" :size="19" class="sicon" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>

      <div class="nav-label">资料库</div>
      <div class="nav-sec">
        <RouterLink v-for="item in libNav" :key="item.to" :to="item.to" class="slink">
          <Icon :name="item.icon" :size="19" class="sicon" />
          <span>{{ item.label }}</span>
          <small v-if="item.to === '/collection/offline' && lib.offlineIds.length" class="badge">{{ lib.offlineIds.length }}</small>
          <small v-else-if="item.to === '/collection/local' && lib.localTracks.length" class="badge">{{ lib.localTracks.length }}</small>
        </RouterLink>
      </div>

      <div class="nav-label row-between">
        <span>播放列表</span>
        <button class="add-pl" aria-label="新建歌单" title="新建歌单" @click="newPl"><Icon name="plus" :size="15" /></button>
      </div>
      <div class="nav-sec">
        <RouterLink
          v-for="pl in lib.playlists"
          :key="pl.id"
          :to="`/collection/playlist/${pl.id}`"
          class="slink"
          @contextmenu.prevent="playlistMenu(pl, $event)"
        >
          <Icon name="list" :size="18" class="sicon" />
          <span>{{ pl.name }}</span>
          <small class="badge">{{ pl.trackIds.length }}</small>
        </RouterLink>
        <button v-if="!lib.playlists.length" class="slink muted" @click="newPl">
          <Icon name="plus" :size="18" class="sicon" />
          <span>新建歌单…</span>
        </button>
      </div>
    </nav>

    <div class="side-foot">
      <button v-if="!isPwaInstalled && (canInstallPwa || isIosBrowser)" class="slink install-btn" @click="promptPwaInstall">
        <Icon name="download" :size="18" class="sicon" />
        <span>安装桌面应用</span>
      </button>
      <label class="slink" tabindex="0" @keydown.enter.prevent="($event.currentTarget as HTMLElement).click()">
        <Icon name="folder" :size="18" class="sicon" />
        <span>导入本地音乐</span>
        <input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus,.lrc" hidden @change="quickImport" />
      </label>
      <RouterLink to="/cache" class="slink">
        <Icon name="downloaded" :size="18" class="sicon" />
        <span>缓存管理中心</span>
      </RouterLink>
      <button class="slink" @click="ui.shortcutsOpen = true">
        <Icon name="sliders" :size="18" class="sicon" />
        <span>快捷键</span>
        <kbd class="kbd-hint">?</kbd>
      </button>
      <RouterLink to="/settings" class="slink">
        <Icon name="gear" :size="18" class="sicon" />
        <span>设置与皮肤</span>
      </RouterLink>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  display: none;
}
@media (min-width: 768px) and (min-height: 521px) {
  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    width: var(--sidebar-w);
    z-index: 42;
    display: flex;
    flex-direction: column;
    padding: 16px 12px 14px;
    border-right: .5px solid var(--sep);
    box-shadow: none;
  }
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px 12px;
  text-decoration: none;
  border-radius: 10px;
}
.brand-icon {
  width: 34px;
  height: 34px;
  border-radius: 8px;
}
.brand-name { font-weight: 700; font-size: 16px; line-height: 1.2; }
.brand-sub { font-size: 11px; color: var(--label-2); }
.side-search {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 2px 10px;
  padding: 7px 10px;
  border-radius: 9px;
  background: var(--fill);
  color: var(--label-2);
}
.side-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 13px;
  color: var(--label);
  outline: none;
}
.ss-ic { flex: none; }
.nav-scroll {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: thin;
}
.nav-sec { display: flex; flex-direction: column; gap: 2px; }
.nav-label {
  margin: 14px 10px 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--label-2);
  letter-spacing: .04em;
  text-transform: uppercase;
}
.row-between { display: flex; align-items: center; justify-content: space-between; }
.add-pl { color: var(--accent); display: grid; place-items: center; padding: 3px; border-radius: 5px; }
.add-pl:hover { background: var(--fill); }
.slink {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 9px;
  font-size: 14px;
  font-weight: 500;
  color: var(--label);
  text-decoration: none;
  cursor: pointer;
  transition: background .15s;
}
.slink span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left; }
.slink:hover { background: var(--fill); }
.sicon { color: var(--accent); flex: none; }
.slink.router-link-active:not(.exact),
.slink.exact.router-link-exact-active {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  color: var(--accent);
  font-weight: 600;
}
.slink.muted { color: var(--label-2); }
.badge { font-size: 12px; color: var(--label-2); font-variant-numeric: tabular-nums; }
.kbd-hint {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--fill);
  color: var(--label-2);
}
.side-foot {
  padding-top: 10px;
  margin-top: 8px;
  border-top: .5px solid var(--sep);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
</style>
