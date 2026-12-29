<script setup lang="ts">
import Icon from './Icon.vue'
const tabs = [
  { to: '/', label: '主页', icon: 'home' },
  { to: '/browse', label: '浏览', icon: 'grid' },
  { to: '/library', label: '资料库', icon: 'library' },
  { to: '/search', label: '搜索', icon: 'search' },
]
</script>

<template>
  <nav class="tabbar glass" aria-label="底部导航">
    <RouterLink v-for="t in tabs" :key="t.to" :to="t.to" class="tab" :class="{ exact: t.to === '/' }">
      <Icon :name="t.icon" :size="22" />
      <span>{{ t.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(var(--tabbar-h) + env(safe-area-inset-bottom));
  padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  display: flex;
  z-index: 41;
  border-top: .5px solid var(--sep);
  border-radius: 0;
}
.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 10px;
  color: var(--label-2);
  text-decoration: none;
  font-weight: 500;
}
.tab.router-link-active:not(.exact), .tab.exact.router-link-exact-active { color: var(--accent); }
/* 手机横屏紧凑模式：图标与文字并排，节省高度 */
@media (max-height: 520px) and (orientation: landscape) {
  .tab { flex-direction: row; gap: 6px; font-size: 12px; }
}
@media (min-width: 768px) and (min-height: 521px) {
  .tabbar { display: none; }
}
</style>
