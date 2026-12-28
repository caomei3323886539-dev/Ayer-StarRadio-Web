<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ src: string | null; alt?: string; radius?: number }>()
const failed = ref(false)
</script>

<template>
  <div class="art" :style="{ borderRadius: (radius ?? 8) + 'px' }">
    <img v-if="src && !failed" :src="src" :alt="alt" loading="lazy" decoding="async" @error="failed = true" />
    <div v-else class="art-ph">♪</div>
  </div>
</template>

<style scoped>
.art { position: relative; overflow: hidden; aspect-ratio: 1; background: var(--fill); box-shadow: 0 0 0 .5px var(--sep) inset; }
.art img { width: 100%; height: 100%; object-fit: cover; display: block; }
.art-ph { display: grid; place-items: center; width: 100%; height: 100%; color: #fff; font-size: 40%; background: linear-gradient(135deg, var(--skin-2), var(--skin-3)); }
</style>
