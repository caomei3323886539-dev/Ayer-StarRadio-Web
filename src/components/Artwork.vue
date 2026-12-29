<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveCachedCover } from '../lib/coverCache'

const props = defineProps<{ src: string | null; alt?: string; radius?: number; eager?: boolean }>()

const host = ref<HTMLElement>()
const inView = ref(Boolean(props.eager))
const displaySrc = ref<string | null>(null)
const loaded = ref(false)
const failed = ref(false)

let observer: IntersectionObserver | null = null
let loadSeq = 0

async function triggerLoad() {
  const url = props.src
  const my = ++loadSeq
  failed.value = false
  loaded.value = false
  if (!url) {
    displaySrc.value = null
    return
  }
  if (/^(blob:|data:)/.test(url)) {
    displaySrc.value = url
    return
  }
  const resolved = await resolveCachedCover(url)
  if (my !== loadSeq) return
  if (resolved) {
    displaySrc.value = resolved
  } else {
    // 兜底交由原生 <img> 直接尝试
    displaySrc.value = url
  }
}

watch(
  () => [props.src, inView.value] as const,
  ([, visible]) => {
    if (visible) void triggerLoad()
  },
  { immediate: true },
)

onMounted(() => {
  if (inView.value || typeof IntersectionObserver === 'undefined') {
    inView.value = true
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        inView.value = true
        observer?.disconnect()
        observer = null
      }
    },
    { rootMargin: '160px' },
  )
  if (host.value) observer.observe(host.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <div ref="host" class="art" :style="{ borderRadius: (radius ?? 8) + 'px' }">
    <img
      v-if="displaySrc && !failed"
      :src="displaySrc"
      :alt="alt ?? ''"
      :class="{ ready: loaded }"
      loading="lazy"
      decoding="async"
      @load="loaded = true"
      @error="failed = true"
    />
    <div v-if="!displaySrc || failed" class="art-ph">♪</div>
  </div>
</template>

<style scoped>
.art {
  position: relative;
  overflow: hidden;
  aspect-ratio: 1;
  background: var(--fill);
  box-shadow: 0 0 0 .5px var(--sep) inset;
}
.art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  opacity: 0;
  transition: opacity .22s ease;
}
.art img.ready { opacity: 1; }
.art-ph {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: #fff;
  font-size: 40%;
  background: linear-gradient(135deg, var(--skin-2), var(--skin-3));
}
</style>
