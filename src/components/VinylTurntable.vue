<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import Artwork from './Artwork.vue'

const props = defineProps<{ coverUrl: string | null; playing: boolean }>()

// 使用 requestAnimationFrame 驱动角度，暂停时原地停转，续播时从当前角度无缝接续（24°/秒）
const deg = ref(0)
let raf = 0
let last = 0

function tick(now: number) {
  if (!props.playing) { raf = 0; return }
  if (last) {
    const dt = Math.min(0.064, (now - last) / 1000)
    deg.value = (deg.value + dt * 24) % 360
  }
  last = now
  raf = requestAnimationFrame(tick)
}

watch(() => props.playing, (on) => {
  if (on && !raf) {
    last = 0
    raf = requestAnimationFrame(tick)
  } else if (!on && raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
}, { immediate: true })

onBeforeUnmount(() => { if (raf) cancelAnimationFrame(raf) })
</script>

<template>
  <div class="turntable">
    <!-- 外圈磨砂玻璃托盘 -->
    <div class="platter-halo" />

    <!-- 旋转黑胶主体（纯 GPU transform） -->
    <div class="disc" :style="{ transform: `rotate(${deg}deg)` }">
      <div class="grooves" />
      <div class="sheen" />
      <div class="label-ring">
        <Artwork :src="coverUrl" :radius="999" class="label-art" />
        <div class="spindle" />
      </div>
    </div>

    <!-- 右上金属唱针：随 playing 平滑落针 / 抬针 -->
    <svg class="tonearm" :class="{ on: playing }" viewBox="0 0 120 180" aria-hidden="true">
      <defs>
        <linearGradient id="armMetal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f5f7fa" />
          <stop offset="45%" stop-color="#b8c0cc" />
          <stop offset="100%" stop-color="#6e7684" />
        </linearGradient>
      </defs>
      <!-- 底座轴心 -->
      <circle cx="88" cy="28" r="18" fill="#1e222b" stroke="rgba(255,255,255,.3)" stroke-width="1.5" />
      <circle cx="88" cy="28" r="10" fill="url(#armMetal)" />
      <circle cx="88" cy="28" r="3.5" fill="#2a2f3a" />
      <!-- 平衡锤 -->
      <rect x="82" y="4" width="12" height="10" rx="3" fill="url(#armMetal)" />
      <!-- S 形金属唱臂 + 唱头 -->
      <path d="M88 34 L86 98 Q85 118 68 136 L48 154" fill="none" stroke="url(#armMetal)" stroke-width="5.2" stroke-linecap="round" />
      <g transform="translate(45,155) rotate(-42)">
        <rect x="-7" y="-5" width="16" height="10" rx="2.5" fill="#232730" stroke="rgba(255,255,255,.45)" stroke-width="1" />
        <rect x="-10" y="-1.5" width="4" height="3" rx="1" fill="#e5e9f0" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.turntable {
  position: relative;
  width: 100%;
  max-width: 370px;
  aspect-ratio: 1;
  margin: 0 auto;
  display: grid;
  place-items: center;
  user-select: none;
}
.platter-halo {
  position: absolute;
  width: 90%;
  height: 90%;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent) 26%, transparent), rgba(255,255,255,.07) 62%, transparent 75%);
  border: 1px solid rgba(255,255,255,.22);
  box-shadow: 0 22px 55px rgba(0,0,0,.55);
}
.disc {
  position: relative;
  width: 84%;
  height: 84%;
  border-radius: 50%;
  background: radial-gradient(circle, #20242d 0%, #111319 56%, #090b0f 92%, #1d212b 100%);
  box-shadow: 0 18px 44px rgba(0,0,0,.65), inset 0 0 0 1.5px rgba(255,255,255,.14);
  display: grid;
  place-items: center;
  will-change: transform;
}
.grooves {
  position: absolute;
  inset: 4%;
  border-radius: 50%;
  background: repeating-radial-gradient(
    circle at center,
    rgba(255,255,255,.045) 0px,
    rgba(255,255,255,.045) 1px,
    transparent 1.5px,
    transparent 5px
  );
  pointer-events: none;
}
.sheen {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: conic-gradient(
    from 32deg,
    transparent 0deg,
    rgba(255,255,255,.13) 26deg,
    transparent 56deg,
    transparent 180deg,
    rgba(255,255,255,.11) 206deg,
    transparent 236deg
  );
  pointer-events: none;
}
.label-ring {
  position: relative;
  width: 44%;
  height: 44%;
  border-radius: 50%;
  padding: 4px;
  background: linear-gradient(135deg, rgba(255,255,255,.35), rgba(255,255,255,.08));
  box-shadow: 0 0 0 5px #0b0d12;
  display: grid;
  place-items: center;
}
.label-art {
  width: 100%;
  height: 100%;
  border-radius: 50% !important;
}
.spindle {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ffffff, #8f98a8 65%, #1c2028 100%);
  box-shadow: 0 0 0 3px rgba(10,12,16,.85);
}
.tonearm {
  position: absolute;
  top: -2%;
  right: -4%;
  width: 38%;
  height: 56%;
  transform-origin: 73.3% 15.5%;
  transform: rotate(-4deg);
  transition: transform .48s cubic-bezier(.22, 1, .36, 1);
  filter: drop-shadow(0 8px 14px rgba(0,0,0,.55));
  pointer-events: none;
}
.tonearm.on {
  transform: rotate(20deg);
}
</style>
