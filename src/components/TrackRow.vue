<script setup lang="ts">
import type { Track } from '../lib/catalog'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { trackMenu } from '../actions'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const props = defineProps<{ track: Track; list: Track[]; index: number; number?: boolean; playlistId?: string }>()
const lib = useLibrary()
const player = usePlayer()
const play = () => player.playList(props.list, props.index)
</script>

<template>
  <div
    class="row"
    :class="{ active: player.current?.id === track.id }"
    role="button"
    tabindex="0"
    :aria-label="`播放 ${track.title} - ${track.artist}`"
    @click="play"
    @keydown.enter.prevent="play"
    @keydown.space.prevent="play"
    @contextmenu.prevent="trackMenu(track, { playlistId, event: $event })"
  >
    <span v-if="number" class="num">{{ index + 1 }}</span>
    <Artwork v-else :src="track.coverUrl" class="thumb" :radius="6" />
    <div class="meta">
      <div class="title">
        <span v-if="player.current?.id === track.id" class="eq" :class="{ on: player.playing }" aria-hidden="true"><i /><i /><i /></span>
        {{ track.title }}
        <span v-if="track.id.startsWith('local:')" class="tag">本机</span>
      </div>
      <div class="sub">{{ track.artist }}<template v-if="track.album && !number"> · {{ track.album }}</template></div>
    </div>
    <span v-if="lib.progress[track.id] != null" class="dl-prog">{{ Math.round(lib.progress[track.id] * 100) }}%</span>
    <span v-else-if="lib.isOffline(track.id) && !track.id.startsWith('local:')" class="dl-badge" title="已离线缓存">
      <Icon name="downloaded" :size="16" />
    </span>
    <button class="icon-btn more" :aria-label="`${track.title} 更多操作`" @click.stop="trackMenu(track, { playlistId })">
      <Icon name="more" />
    </button>
  </div>
</template>

<style scoped>
.row { display: flex; align-items: center; gap: 12px; padding: 6px 4px; border-radius: 8px; cursor: pointer; position: relative; }
.row:hover { background: var(--fill); }
.row::after { content: ''; position: absolute; left: 60px; right: 4px; bottom: 0; border-bottom: .5px solid var(--sep); }
.row:active { opacity: .7; }
.thumb { width: 48px; flex: none; }
.num { width: 48px; text-align: center; color: var(--label-2); font-variant-numeric: tabular-nums; }
.meta { flex: 1; min-width: 0; }
.title, .sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title { font-size: 16px; display: flex; align-items: center; gap: 6px; }
.tag { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: var(--fill); color: var(--label-2); font-weight: 600; flex: none; }
.sub { font-size: 13px; color: var(--label-2); margin-top: 2px; }
.active .title { color: var(--accent); }
.dl-badge { color: var(--label-2); display: grid; place-items: center; flex: none; }
.dl-prog { font-size: 11px; color: var(--accent); font-variant-numeric: tabular-nums; font-weight: 600; flex: none; }
.more { color: var(--label-2); }
.eq { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; flex: none; }
.eq i { width: 3px; height: 4px; background: var(--accent); border-radius: 1px; }
.eq.on i { animation: eq 0.9s ease-in-out infinite alternate; }
.eq.on i:nth-child(2) { animation-delay: .3s; }
.eq.on i:nth-child(3) { animation-delay: .6s; }
@keyframes eq { to { height: 12px; } }
</style>
