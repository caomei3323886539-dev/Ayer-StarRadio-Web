<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { openSheet, toast } from '../ui'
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

const TITLES: Record<string, string> = {
  songs: '歌曲',
  favorites: '喜爱',
  recents: '最近播放',
  albums: '专辑',
  artists: '艺人',
  playlists: '歌单',
  offline: '已下载',
  local: '本机音乐',
  new: '新歌上架',
}
const title = computed(() => TITLES[kind.value] ?? playlist.value?.name ?? '')

const list = computed<Track[]>(() => {
  let l: Track[] = []
  if (kind.value === 'songs') l = lib.allTracks
  else if (kind.value === 'favorites') l = lib.pick(lib.favorites)
  else if (kind.value === 'recents') return lib.pick(lib.recents)
  else if (kind.value === 'offline') l = lib.pick(lib.offlineIds)
  else if (kind.value === 'local') l = lib.localTracks
  else if (kind.value === 'new') l = lib.pick(lib.newIds)
  else if (kind.value === 'playlist') return playlist.value ? lib.pick(playlist.value.trackIds) : []
  if (sort.value === 'title') l = [...l].sort((a, b) => a.title.localeCompare(b.title, 'zh'))
  if (sort.value === 'artist') l = [...l].sort((a, b) => a.artist.localeCompare(b.artist, 'zh'))
  return l
})

// ---- 歌曲批量管理 ----
const batchMode = ref(false)
const selectedIds = ref<string[]>([])
const canBatch = computed(() => ['songs', 'favorites', 'recents', 'offline', 'local', 'new', 'playlist'].includes(kind.value))
const selectedTracks = computed(() => list.value.filter((t) => selectedIds.value.includes(t.id)))
const allSelected = computed(() => list.value.length > 0 && selectedIds.value.length === list.value.length)

watch([kind, () => route.params.id], () => {
  batchMode.value = false
  selectedIds.value = []
})

function toggleBatchMode() {
  batchMode.value = !batchMode.value
  selectedIds.value = []
}

function toggleSelect(id: string) {
  if (selectedIds.value.includes(id)) selectedIds.value = selectedIds.value.filter((x) => x !== id)
  else selectedIds.value = [...selectedIds.value, id]
}

function toggleSelectAll() {
  selectedIds.value = allSelected.value ? [] : list.value.map((t) => t.id)
}

function batchEnqueue() {
  if (!selectedTracks.value.length) return
  player.addManyToQueue(selectedTracks.value)
  toast(`已将 ${selectedTracks.value.length} 首歌曲加入播放队列`)
  toggleBatchMode()
}

function batchFav() {
  if (!selectedIds.value.length) return
  if (kind.value === 'favorites') {
    lib.batchRemoveFavorites(selectedIds.value)
    toast(`已取消喜爱 ${selectedIds.value.length} 首歌曲`)
  } else {
    lib.batchAddFavorites(selectedIds.value)
    toast(`已喜爱 ${selectedIds.value.length} 首歌曲`)
  }
  toggleBatchMode()
}

function batchAddPlaylist() {
  if (!selectedIds.value.length) return
  const ids = [...selectedIds.value]
  openSheet({
    title: `将 ${ids.length} 首歌曲添加到歌单`,
    actions: [
      {
        label: '新建歌单…',
        icon: 'plus',
        run: () => {
          const n = prompt('新歌单名称')
          if (n) {
            lib.createPlaylist(n, ids)
            toast(`已新建歌单「${n}」并添加 ${ids.length} 首`)
            toggleBatchMode()
          }
        },
      },
      ...lib.playlists.map((p) => ({
        label: p.name,
        icon: 'list',
        run: () => {
          const added = lib.addManyToPlaylist(p.id, ids)
          toast(`已向「${p.name}」新增 ${added} 首歌曲`)
          toggleBatchMode()
        },
      })),
    ],
  })
}

async function batchDownloadSelected() {
  const targets = selectedTracks.value.filter((t) => !t.id.startsWith('local:') && !lib.isOffline(t.id))
  if (!targets.length) return toast('所选歌曲已全部离线缓存')
  toggleBatchMode()
  toast(`开始离线缓存 ${targets.length} 首歌曲…`)
  await lib.downloadAll(targets)
  toast(`已完成离线缓存（${targets.length} 首）`)
}

async function batchRemove() {
  if (!selectedTracks.value.length) return
  const count = selectedTracks.value.length
  if (kind.value === 'playlist' && playlist.value) {
    lib.removeManyFromPlaylist(playlist.value.id, selectedIds.value)
    toast(`已从歌单移除 ${count} 首歌曲`)
  } else if (kind.value === 'offline') {
    for (const t of selectedTracks.value) await lib.removeDownload(t)
    toast(`已移除 ${count} 首离线缓存`)
  } else if (kind.value === 'local') {
    for (const t of selectedTracks.value) await lib.removeLocal(t.id)
    toast(`已移除 ${count} 首本机音乐`)
  }
  toggleBatchMode()
}

// ---- 歌单拖动排序 ----
const dragFrom = ref<number | null>(null)
const dragOverIdx = ref<number | null>(null)
const canReorder = computed(() => kind.value === 'playlist' && !!playlist.value && list.value.length > 1)

function onDragStart(idx: number) { dragFrom.value = idx }
function onDragOver(idx: number) { dragOverIdx.value = idx }
function onDragDrop(toIdx: number) {
  if (playlist.value && dragFrom.value != null && dragFrom.value !== toIdx) {
    lib.reorderPlaylist(playlist.value.id, dragFrom.value, toIdx)
    toast('歌单顺序已更新')
  }
  dragFrom.value = null
  dragOverIdx.value = null
}
function onDragEnd() {
  dragFrom.value = null
  dragOverIdx.value = null
}
function moveTrack(from: number, to: number) {
  if (!playlist.value) return
  lib.reorderPlaylist(playlist.value.id, from, to)
}

// ---- 整单离线缓存状态 ----
const batchStep = ref<{ cur: number; total: number } | null>(null)
let batchAbort: AbortController | null = null
const onlineUncachedCount = computed(() => list.value.filter((t) => !t.id.startsWith('local:') && !lib.isOffline(t.id)).length)
const hasOnlineTracks = computed(() => list.value.some((t) => !t.id.startsWith('local:')))

async function toggleBatchDownload() {
  if (batchStep.value) {
    batchAbort?.abort()
    batchStep.value = null
    toast('已取消批量离线缓存')
    return
  }
  if (!onlineUncachedCount.value) {
    toast('当前列表歌曲已全部离线缓存')
    return
  }
  batchAbort = new AbortController()
  const total = onlineUncachedCount.value
  batchStep.value = { cur: 1, total }
  await lib.downloadAll(list.value, (cur, tot) => { batchStep.value = { cur, total: tot } }, batchAbort.signal)
  const aborted = batchAbort.signal.aborted
  batchStep.value = null
  batchAbort = null
  if (!aborted) toast(`已完成离线缓存（${total} 首）`)
}
onBeforeUnmount(() => batchAbort?.abort())

// 导入本机音乐
const draggingFile = ref(false)
async function handleFiles(files: FileList | null | undefined) {
  if (!files?.length) return
  const n = await lib.importLocal([...files])
  toast(n ? `成功导入 ${n} 首本机音乐` : '未识别到支持的音频文件')
}
function onFileDrop(e: DragEvent) {
  draggingFile.value = false
  if (dragFrom.value != null) return
  handleFiles(e.dataTransfer?.files)
}

function sortSheet() {
  const o: [string, typeof sort.value][] = [['默认', 'default'], ['歌名 A–Z', 'title'], ['艺人', 'artist']]
  openSheet({ title: '排序方式', actions: o.map(([l, v]) => ({ label: l + (sort.value === v ? '  ✓' : ''), run: () => { sort.value = v; localStorage.setItem('ayer:sort', v) } })) })
}
function plMenu() {
  const p = playlist.value!
  openSheet({
    title: p.name,
    actions: [
      { label: '离线缓存全部', icon: 'download', run: toggleBatchDownload },
      { label: '重命名', run: () => { const n = prompt('歌单名称', p.name); if (n) lib.renamePlaylist(p.id, n) } },
      { label: '删除歌单', icon: 'trash', danger: true, run: () => { if (confirm(`删除「${p.name}」？`)) { lib.deletePlaylist(p.id); router.back() } } },
    ],
  })
}
</script>

<template>
  <div class="page" @dragover.prevent="dragFrom == null && (draggingFile = true)" @dragleave="draggingFile = false" @drop.prevent="onFileDrop">
    <div class="topbar">
      <button class="back" @click="$router.back()"><Icon name="back" :size="22" />资料库</button>
      <div class="top-actions">
        <label v-if="(kind === 'local' || kind === 'songs') && !batchMode" class="link import-link">
          <Icon name="folder" :size="18" />导入本地音乐
          <input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus,.lrc" hidden @change="handleFiles(($event.target as HTMLInputElement).files)" />
        </label>
        <button v-if="canBatch && list.length" class="link" @click="toggleBatchMode">{{ batchMode ? '完成' : '批量管理' }}</button>
        <button v-if="kind === 'playlist' && playlist && !batchMode" class="icon-btn accent" aria-label="歌单菜单" @click="plMenu"><Icon name="more" /></button>
        <button v-else-if="['songs', 'favorites', 'offline', 'local', 'new'].includes(kind) && !batchMode" class="link" @click="sortSheet">排序</button>
      </div>
    </div>

    <h1 class="h1">{{ title }}</h1>

    <div v-if="kind === 'albums'" class="grid2">
      <RouterLink v-for="a in lib.albums" :key="a.name" class="card" :to="{ name: 'album', params: { name: a.name } }">
        <Artwork :src="a.cover" /><div class="ct">{{ a.name }}</div><div class="cs">{{ a.artist }}</div>
      </RouterLink>
    </div>

    <div v-else-if="kind === 'artists'" class="artist-grid">
      <RouterLink v-for="ar in lib.artists" :key="ar.name" class="artist-card" :to="{ name: 'artist', params: { name: ar.name } }">
        <Artwork :src="ar.cover" :radius="999" class="artist-av" />
        <div class="ct">{{ ar.name }}</div>
        <div class="cs">{{ ar.tracks.length }} 首歌曲</div>
      </RouterLink>
    </div>

    <div v-else-if="kind === 'playlists'" class="grid2">
      <RouterLink v-for="p in lib.playlists" :key="p.id" class="card" :to="`/collection/playlist/${p.id}`">
        <Artwork :src="lib.get(p.trackIds[0])?.coverUrl ?? null" /><div class="ct">{{ p.name }}</div><div class="cs">{{ p.trackIds.length }} 首</div>
      </RouterLink>
      <p v-if="!lib.playlists.length" class="empty">还没有歌单，在资料库右上角新建</p>
    </div>

    <template v-else>
      <div v-if="kind === 'local' && !batchMode" class="dropzone" :class="{ drag: draggingFile }">
        <label class="drop-inner">
          <Icon name="folder" :size="26" />
          <div>
            <b>点击选择或拖入手机 / 电脑本地音乐</b>
            <p>支持 MP3 / FLAC / WAV / M4A / OGG（可同时选择同名 .lrc 双语歌词文件，自动读取内嵌封面与标签）</p>
          </div>
          <input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus,.lrc" hidden @change="handleFiles(($event.target as HTMLInputElement).files)" />
        </label>
      </div>

      <!-- 批量管理操作栏 -->
      <div v-if="batchMode" class="batch-bar glass" role="region" aria-label="批量管理操作栏">
        <div class="batch-left">
          <button class="b-chip" @click="toggleSelectAll">{{ allSelected ? '取消全选' : '全选' }}</button>
          <span class="b-cnt">已选 {{ selectedIds.length }} / {{ list.length }} 首</span>
        </div>
        <div class="batch-acts">
          <button class="b-chip" :disabled="!selectedIds.length" @click="batchEnqueue">加入队列</button>
          <button class="b-chip" :disabled="!selectedIds.length" @click="batchFav">{{ kind === 'favorites' ? '取消喜爱' : '喜爱' }}</button>
          <button class="b-chip" :disabled="!selectedIds.length" @click="batchAddPlaylist">加入歌单</button>
          <button v-if="hasOnlineTracks && kind !== 'offline'" class="b-chip" :disabled="!selectedIds.length" @click="batchDownloadSelected">离线缓存</button>
          <button v-if="['playlist', 'offline', 'local'].includes(kind)" class="b-chip danger" :disabled="!selectedIds.length" @click="batchRemove">移除</button>
        </div>
      </div>

      <div v-else-if="list.length" class="actions">
        <button class="btn" @click="player.playList(list, 0, { shuffle: false })"><Icon name="play" :size="18" />播放</button>
        <button class="btn" @click="player.playList(list, 0, { shuffle: true })"><Icon name="shuffle" :size="18" />随机播放</button>
        <button
          v-if="hasOnlineTracks && kind !== 'offline'"
          class="btn"
          :class="{ done: !onlineUncachedCount && !batchStep }"
          @click="toggleBatchDownload"
        >
          <Icon :name="batchStep ? 'close' : onlineUncachedCount ? 'download' : 'downloaded'" :size="18" />
          <span v-if="batchStep">正在缓存 {{ batchStep.cur }}/{{ batchStep.total }} · 取消</span>
          <span v-else-if="onlineUncachedCount">离线缓存全部 ({{ onlineUncachedCount }})</span>
          <span v-else>已全部离线</span>
        </button>
      </div>

      <p v-if="canReorder && !batchMode" class="reorder-tip">提示：可按住左侧 ⋮⋮ 拖动歌曲排序，或使用右侧 ↑ / ↓ 微调顺序</p>

      <TrackRow
        v-for="(t, i) in list"
        :key="t.id"
        :track="t"
        :list="list"
        :index="i"
        :playlist-id="playlist?.id"
        :selectable="batchMode"
        :selected="selectedIds.includes(t.id)"
        :reorderable="canReorder"
        :can-move-up="i > 0"
        :can-move-down="i < list.length - 1"
        :drag-over="dragOverIdx === i && dragFrom !== i"
        @toggle-select="toggleSelect"
        @move-up="moveTrack(i, i - 1)"
        @move-down="moveTrack(i, i + 1)"
        @drag-start="onDragStart"
        @drag-over="onDragOver"
        @drag-drop="onDragDrop"
        @drag-end="onDragEnd"
      />
      <p v-if="!list.length" class="empty">
        {{ kind === 'offline' ? '还没有离线缓存的歌曲，可在歌单或单曲菜单中点击「离线缓存」' : kind === 'local' ? '还没有导入本机音乐' : '这里还空空如也' }}
      </p>
      <button v-if="kind === 'new' && list.length" class="btn wide" @click="lib.dismissNew()">全部标记为已读</button>
    </template>
  </div>
</template>

<style scoped>
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.top-actions { display: flex; align-items: center; gap: 14px; }
.accent, .link { color: var(--accent); font-size: 16px; cursor: pointer; font-weight: 500; }
.import-link { display: inline-flex; align-items: center; gap: 4px; }
.h1 { font-size: 34px; margin: 4px 0 16px; }
.actions { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
.actions .btn { flex: 1; min-width: 120px; white-space: nowrap; }
.actions .btn.done { color: var(--label-2); }
.batch-bar {
  position: sticky;
  top: calc(env(safe-area-inset-top) + 8px);
  z-index: 8;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  margin-bottom: 12px;
}
.batch-left { display: flex; align-items: center; gap: 10px; }
.b-cnt { font-size: 13px; color: var(--label-2); font-weight: 600; font-variant-numeric: tabular-nums; }
.batch-acts { display: flex; flex-wrap: wrap; gap: 6px; }
.b-chip {
  padding: 6px 11px;
  border-radius: 8px;
  background: var(--fill);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}
.b-chip.danger { color: #ff3b30; }
.b-chip:disabled { opacity: .4; cursor: not-allowed; }
.reorder-tip { margin: 0 0 8px; font-size: 12px; color: var(--label-2); }
.artist-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 20px 14px; }
.artist-card { text-align: center; text-decoration: none; }
.artist-av { border-radius: 50% !important; width: 86%; margin: 0 auto 6px; }
.dropzone {
  border: 1.5px dashed var(--sep);
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 16px;
  background: var(--fill);
  transition: border-color .2s, background .2s;
}
.dropzone.drag { border-color: var(--accent); background: var(--accent-soft); }
.drop-inner { display: flex; align-items: center; gap: 14px; cursor: pointer; color: var(--accent); }
.drop-inner b { display: block; color: var(--label); font-size: 15px; }
.drop-inner p { margin: 4px 0 0; color: var(--label-2); font-size: 12px; line-height: 1.45; }
.empty { text-align: center; color: var(--label-2); padding: 40px 0; grid-column: 1/-1; font-size: 15px; }
.wide { width: 100%; margin-top: 16px; }
</style>
