<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Track } from '../lib/catalog'
import { computeVirtualWindow } from '../lib/virtualList'
import TrackRow from './TrackRow.vue'

const props = withDefaults(
  defineProps<{
    tracks: Track[]
    playlistId?: string
    number?: boolean
    selectable?: boolean
    selectedIds?: string[]
    reorderable?: boolean
    dragFrom?: number | null
    dragOverIdx?: number | null
    itemHeight?: number
    threshold?: number
  }>(),
  {
    itemHeight: 62,
    threshold: 40,
    selectedIds: () => [],
  },
)

const emit = defineEmits<{
  (e: 'toggle-select', id: string): void
  (e: 'move-up', index: number): void
  (e: 'move-down', index: number): void
  (e: 'drag-start', index: number): void
  (e: 'drag-over', index: number): void
  (e: 'drag-drop', index: number): void
  (e: 'drag-end'): void
}>()

const rootEl = ref<HTMLElement>()
const scrollOffset = ref(0)
const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 800)

// 超过阈值且不在拖拽排序模式时自动启用虚拟滚动窗口
const virtualActive = computed(() => !props.reorderable && props.tracks.length > props.threshold)

const win = computed(() => {
  if (!virtualActive.value) {
    return { start: 0, end: props.tracks.length, offsetY: 0, totalHeight: props.tracks.length * props.itemHeight }
  }
  return computeVirtualWindow({
    total: props.tracks.length,
    itemHeight: props.itemHeight,
    scrollTop: scrollOffset.value,
    viewportHeight: viewportH.value,
    overscan: 6,
  })
})

const visibleItems = computed(() =>
  props.tracks.slice(win.value.start, win.value.end).map((track, idx) => ({
    track,
    realIndex: win.value.start + idx,
  })),
)

let rafId = 0
function measure() {
  rafId = 0
  if (!rootEl.value) return
  const rect = rootEl.value.getBoundingClientRect()
  scrollOffset.value = Math.max(0, -rect.top)
  viewportH.value = window.innerHeight || 800
}
function onScroll() {
  if (!virtualActive.value || rafId) return
  rafId = requestAnimationFrame(measure)
}

onMounted(() => {
  measure()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div
    ref="rootEl"
    class="vlist"
    :style="virtualActive ? { height: `${win.totalHeight}px` } : undefined"
    :data-virtual="virtualActive ? 'on' : 'off'"
  >
    <div :style="virtualActive ? { transform: `translateY(${win.offsetY}px)` } : undefined">
      <TrackRow
        v-for="item in visibleItems"
        :key="item.track.id"
        :track="item.track"
        :list="tracks"
        :index="item.realIndex"
        :number="number"
        :playlist-id="playlistId"
        :selectable="selectable"
        :selected="selectedIds.includes(item.track.id)"
        :reorderable="reorderable"
        :can-move-up="item.realIndex > 0"
        :can-move-down="item.realIndex < tracks.length - 1"
        :drag-over="dragOverIdx === item.realIndex && dragFrom !== item.realIndex"
        @toggle-select="emit('toggle-select', $event)"
        @move-up="emit('move-up', $event)"
        @move-down="emit('move-down', $event)"
        @drag-start="emit('drag-start', $event)"
        @drag-over="emit('drag-over', $event)"
        @drag-drop="emit('drag-drop', $event)"
        @drag-end="emit('drag-end')"
      />
    </div>
  </div>
</template>

<style scoped>
.vlist { position: relative; }
</style>
