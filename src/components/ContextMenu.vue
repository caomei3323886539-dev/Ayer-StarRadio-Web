<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ui } from '../ui'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'

const menuEl = ref<HTMLElement>()
const pos = ref({ left: 0, top: 0 })

function reposition() {
  const m = ui.contextMenu
  if (!m) return
  const w = menuEl.value?.offsetWidth || 236
  const h = menuEl.value?.offsetHeight || 280
  const vw = window.innerWidth
  const vh = window.innerHeight
  const left = Math.max(8, Math.min(m.x, vw - w - 8))
  const top = Math.max(8, Math.min(m.y, vh - h - 8))
  pos.value = { left, top }
}

watch(
  () => ui.contextMenu,
  async (val) => {
    if (!val) return
    pos.value = { left: val.x, top: val.y }
    await nextTick()
    reposition()
    menuEl.value?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  },
)

const styleObj = computed(() => ({ left: `${pos.value.left}px`, top: `${pos.value.top}px` }))

function close() { ui.contextMenu = null }
function run(fn: () => void) {
  ui.contextMenu = null
  setTimeout(fn, 0)
}

function onKeyDown(e: KeyboardEvent) {
  if (!ui.contextMenu) return
  const items = [...(menuEl.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
  if (!items.length) return
  const cur = items.indexOf(document.activeElement as HTMLButtonElement)
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    items[(cur + 1) % items.length].focus()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    items[(cur - 1 + items.length) % items.length].focus()
  } else if (e.key === 'Home') {
    e.preventDefault()
    items[0].focus()
  } else if (e.key === 'End') {
    e.preventDefault()
    items[items.length - 1].focus()
  }
}

function onWindowScroll() { if (ui.contextMenu) close() }
onMounted(() => window.addEventListener('scroll', onWindowScroll, true))
onBeforeUnmount(() => window.removeEventListener('scroll', onWindowScroll, true))
</script>

<template>
  <div v-if="ui.contextMenu" class="ctx-backdrop" @click="close" @contextmenu.prevent="close">
    <div
      ref="menuEl"
      class="ctx-menu glass"
      role="menu"
      :aria-label="ui.contextMenu.track?.title || ui.contextMenu.title || '操作菜单'"
      :style="styleObj"
      @click.stop
      @keydown="onKeyDown"
    >
      <div v-if="ui.contextMenu.track" class="ctx-head">
        <Artwork :src="ui.contextMenu.track.coverUrl" style="width: 34px" :radius="5" />
        <div class="ctx-meta">
          <div class="ctx-t">{{ ui.contextMenu.track.title }}</div>
          <div class="ctx-s">{{ ui.contextMenu.track.artist }}</div>
        </div>
      </div>
      <div v-else-if="ui.contextMenu.title" class="ctx-head">
        <div class="ctx-meta">
          <div class="ctx-t">{{ ui.contextMenu.title }}</div>
          <div v-if="ui.contextMenu.subtitle" class="ctx-s">{{ ui.contextMenu.subtitle }}</div>
        </div>
      </div>

      <button
        v-for="a in ui.contextMenu.actions"
        :key="a.label"
        class="ctx-item"
        :class="{ danger: a.danger }"
        role="menuitem"
        @click="run(a.run)"
      >
        <span>{{ a.label }}</span>
        <Icon v-if="a.icon" :name="a.icon" :size="16" class="ctx-icon" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.ctx-backdrop {
  position: fixed;
  inset: 0;
  z-index: 96;
}
.ctx-menu {
  position: fixed;
  width: 236px;
  max-height: min(76vh, 420px);
  overflow-y: auto;
  border-radius: 12px;
  padding: 5px;
  box-shadow: 0 14px 40px rgba(0, 0, 0, .24), 0 0 0 .5px var(--sep);
}
.ctx-head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px 9px;
  margin-bottom: 4px;
  border-bottom: .5px solid var(--sep);
}
.ctx-meta { flex: 1; min-width: 0; }
.ctx-t, .ctx-s { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ctx-t { font-size: 13px; font-weight: 700; color: var(--label); }
.ctx-s { font-size: 11px; color: var(--label-2); margin-top: 1px; }
.ctx-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 500;
  color: var(--label);
  text-align: left;
}
.ctx-item:hover, .ctx-item:focus-visible {
  background: var(--accent);
  color: #fff;
  outline: none;
}
.ctx-item.danger { color: #ff3b30; }
.ctx-item.danger:hover, .ctx-item.danger:focus-visible {
  background: #ff3b30;
  color: #fff;
}
.ctx-icon { flex: none; opacity: .88; }
</style>
