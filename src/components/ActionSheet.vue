<script setup lang="ts">
import { ui } from '../ui'
import Artwork from './Artwork.vue'
import Icon from './Icon.vue'
function run(fn: () => void) { ui.sheet = null; setTimeout(fn, 0) }
</script>

<template>
  <Transition name="fade">
    <div v-if="ui.sheet" class="backdrop" @click="ui.sheet = null" />
  </Transition>
  <Transition name="up">
    <div v-if="ui.sheet" class="sheet" role="dialog" aria-modal="true" :aria-label="ui.sheet.track?.title || ui.sheet.title || '操作菜单'">
      <div class="group">
        <div v-if="ui.sheet.track" class="head">
          <Artwork :src="ui.sheet.track.coverUrl" style="width: 48px" :radius="6" />
          <div><div class="t">{{ ui.sheet.track.title }}</div><div class="s">{{ ui.sheet.track.artist }}</div></div>
        </div>
        <div v-else-if="ui.sheet.title" class="head"><div class="t">{{ ui.sheet.title }}</div></div>
        <button v-for="a in ui.sheet.actions" :key="a.label" class="act" :class="{ danger: a.danger }" @click="run(a.run)">
          <span>{{ a.label }}</span><Icon v-if="a.icon" :name="a.icon" :size="20" />
        </button>
      </div>
      <button class="group cancel" @click="ui.sheet = null">取消</button>
    </div>
  </Transition>
  <Transition name="fade"><div v-if="ui.toast" class="toast glass" role="status" aria-live="polite">{{ ui.toast }}</div></Transition>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; background: #0006; z-index: 90; }
.sheet { position: fixed; left: 8px; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom)); z-index: 91; display: flex; flex-direction: column; gap: 8px; max-width: 520px; margin: 0 auto; max-height: 80vh; }
.group { background: var(--bg-elev); border-radius: 14px; overflow: auto; }
.head { display: flex; gap: 12px; align-items: center; padding: 12px 16px; border-bottom: .5px solid var(--sep); }
.t { font-weight: 600; } .s { font-size: 13px; color: var(--label-2); }
.act { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; font-size: 17px; color: var(--label); border-bottom: .5px solid var(--sep); }
.act:last-child { border-bottom: 0; }
.act:active { background: var(--fill); }
.danger { color: #ff3b30; }
.cancel { padding: 16px; font-size: 17px; font-weight: 600; color: var(--accent); }
.toast { position: fixed; left: 50%; top: 40%; transform: translate(-50%, -50%); padding: 12px 20px; border-radius: 14px; z-index: 100; font-weight: 600; width: max-content; max-width: min(88vw, 380px); text-align: center; }
.up-enter-active, .up-leave-active { transition: transform .3s cubic-bezier(.2,.9,.3,1); }
.up-enter-from, .up-leave-to { transform: translateY(110%); }
</style>
