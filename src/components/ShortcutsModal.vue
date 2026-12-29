<script setup lang="ts">
import { SHORTCUT_LIST } from '../lib/shortcuts'
import { ui } from '../ui'
import Icon from './Icon.vue'
</script>

<template>
  <Transition name="fade">
    <div
      v-if="ui.shortcutsOpen"
      class="sc-mask"
      role="dialog"
      aria-modal="true"
      aria-label="键盘快捷键说明"
      @click.self="ui.shortcutsOpen = false"
    >
      <div class="sc-card glass">
        <header class="sc-head">
          <h2>键盘快捷键</h2>
          <button class="icon-btn" aria-label="关闭快捷键说明" @click="ui.shortcutsOpen = false">
            <Icon name="close" :size="19" />
          </button>
        </header>
        <div class="sc-list">
          <div v-for="item in SHORTCUT_LIST" :key="item.keys" class="sc-row">
            <span class="sc-desc">{{ item.desc }}</span>
            <kbd class="sc-key">{{ item.keys }}</kbd>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.sc-mask {
  position: fixed;
  inset: 0;
  z-index: 98;
  background: rgba(0, 0, 0, .52);
  display: grid;
  place-items: center;
  padding: 16px;
}
.sc-card {
  width: 100%;
  max-width: 440px;
  max-height: 82dvh;
  border-radius: 18px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.sc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: .5px solid var(--sep);
}
.sc-head h2 { margin: 0; font-size: 18px; }
.sc-list {
  overflow-y: auto;
  padding: 8px 18px 14px;
}
.sc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-bottom: .5px solid var(--sep);
  font-size: 14px;
}
.sc-row:last-child { border-bottom: 0; }
.sc-desc { color: var(--label); }
.sc-key {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--fill);
  color: var(--accent);
  white-space: nowrap;
}
</style>
