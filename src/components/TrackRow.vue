<script setup lang="ts">
import type { Track } from '../lib/catalog'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { trackMenu } from '../actions'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const props = defineProps<{
  track: Track
  list: Track[]
  index: number
  number?: boolean
  playlistId?: string
  selectable?: boolean
  selected?: boolean
  reorderable?: boolean
  canMoveUp?: boolean
  canMoveDown?: boolean
  dragOver?: boolean
  snippet?: string
}>()

const emit = defineEmits<{
  (e: 'toggle-select', id: string): void
  (e: 'move-up', index: number): void
  (e: 'move-down', index: number): void
  (e: 'drag-start', index: number): void
  (e: 'drag-over', index: number): void
  (e: 'drag-drop', index: number): void
  (e: 'drag-end'): void
}>()

const lib = useLibrary()
const player = usePlayer()

function onRowClick() {
  if (props.selectable) {
    emit('toggle-select', props.track.id)
    return
  }
  player.playList(props.list, props.index)
}
</script>

<template>
  <div
    class="row"
    :class="{
      active: !selectable && player.current?.id === track.id,
      picked: selectable && selected,
      'drag-over': dragOver,
    }"
    :draggable="reorderable && !selectable"
    role="button"
    tabindex="0"
    :aria-label="selectable ? `选择 ${track.title}` : `播放 ${track.title} - ${track.artist}`"
    :aria-pressed="selectable ? !!selected : undefined"
    @click="onRowClick"
    @keydown.enter.prevent="onRowClick"
    @keydown.space.prevent="onRowClick"
    @contextmenu.prevent="!selectable && trackMenu(track, { playlistId, event: $event })"
    @dragstart="reorderable && !selectable && emit('drag-start', index)"
    @dragover.prevent="reorderable && !selectable && emit('drag-over', index)"
    @drop.prevent="reorderable && !selectable && emit('drag-drop', index)"
    @dragend="reorderable && !selectable && emit('drag-end')"
  >
    <span v-if="selectable" class="chk" :class="{ on: selected }" aria-hidden="true">
      <Icon v-if="selected" name="check" :size="13" />
    </span>
    <span v-else-if="reorderable" class="drag-handle" title="拖动排序" aria-hidden="true">⋮⋮</span>

    <span v-if="number" class="num">{{ index + 1 }}</span>
    <Artwork v-else :src="track.coverUrl" class="thumb" :radius="6" />

    <div class="meta">
      <div class="title">
        <span v-if="!selectable && player.current?.id === track.id" class="eq" :class="{ on: player.playing }" aria-hidden="true"><i /><i /><i /></span>
        {{ track.title }}
        <span v-if="track.id.startsWith('local:')" class="tag">本机</span>
      </div>
      <div class="sub">{{ track.artist }}<template v-if="track.album && !number"> · {{ track.album }}</template></div>
      <div v-if="snippet" class="snippet">♪ {{ snippet }}</div>
    </div>

    <span v-if="lib.progress[track.id] != null" class="dl-prog">{{ Math.round(lib.progress[track.id] * 100) }}%</span>
    <span v-else-if="lib.isOffline(track.id) && !track.id.startsWith('local:')" class="dl-badge" title="已离线缓存">
      <Icon name="downloaded" :size="16" />
    </span>

    <div v-if="reorderable && !selectable" class="move-btns" @click.stop>
      <button class="mv" :disabled="!canMoveUp" aria-label="上移" title="上移" @click="emit('move-up', index)">↑</button>
      <button class="mv" :disabled="!canMoveDown" aria-label="下移" title="下移" @click="emit('move-down', index)">↓</button>
    </div>

    <button v-if="!selectable" class="icon-btn more" :aria-label="`${track.title} 更多操作`" @click.stop="trackMenu(track, { playlistId })">
      <Icon name="more" />
    </button>
  </div>
</template>

<style scoped>
.row { display: flex; align-items: center; gap: 10px; padding: 6px 4px; border-radius: 8px; cursor: pointer; position: relative; transition: background .15s, box-shadow .15s; }
.row:hover { background: var(--fill); }
.row.picked { background: var(--accent-soft); }
.row.drag-over { box-shadow: 0 -2px 0 0 var(--accent); }
.row::after { content: ''; position: absolute; left: 60px; right: 4px; bottom: 0; border-bottom: .5px solid var(--sep); }
.row:active { opacity: .75; }
.chk {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--label-2);
  display: grid;
  place-items: center;
  flex: none;
}
.chk.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.drag-handle {
  color: var(--label-3);
  font-size: 14px;
  letter-spacing: -2px;
  padding: 0 4px;
  cursor: grab;
  user-select: none;
  flex: none;
}
.drag-handle:active { cursor: grabbing; }
.thumb { width: 48px; flex: none; }
.num { width: 40px; text-align: center; color: var(--label-2); font-variant-numeric: tabular-nums; flex: none; }
.meta { flex: 1; min-width: 0; }
.title, .sub, .snippet { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title { font-size: 16px; display: flex; align-items: center; gap: 6px; }
.tag { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: var(--fill); color: var(--label-2); font-weight: 600; flex: none; }
.sub { font-size: 13px; color: var(--label-2); margin-top: 2px; }
.snippet { font-size: 12px; color: var(--accent); margin-top: 3px; opacity: .9; }
.active .title { color: var(--accent); }
.dl-badge { color: var(--label-2); display: grid; place-items: center; flex: none; }
.dl-prog { font-size: 11px; color: var(--accent); font-variant-numeric: tabular-nums; font-weight: 600; flex: none; }
.move-btns { display: inline-flex; gap: 3px; flex: none; }
.mv { width: 24px; height: 24px; border-radius: 6px; background: var(--fill); color: var(--label-2); font-size: 12px; font-weight: 700; display: grid; place-items: center; }
.mv:hover:not(:disabled) { background: var(--accent-soft); color: var(--accent); }
.mv:disabled { opacity: .28; cursor: not-allowed; }
.more { color: var(--label-2); }
.eq { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; flex: none; }
.eq i { width: 3px; height: 4px; background: var(--accent); border-radius: 1px; }
.eq.on i { animation: eq 0.9s ease-in-out infinite alternate; }
.eq.on i:nth-child(2) { animation-delay: .3s; }
.eq.on i:nth-child(3) { animation-delay: .6s; }
@keyframes eq { to { height: 12px; } }
</style>
