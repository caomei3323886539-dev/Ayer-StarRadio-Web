<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { toast } from '../ui'
import Artwork from '../components/Artwork.vue'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const player = usePlayer()

const listenMinutes = computed(() => Math.round(lib.stats.listenSeconds / 60))
const listenDisplay = computed(() => {
  const sec = Math.floor(lib.stats.listenSeconds)
  if (sec < 60) return `${sec} 秒`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m} 分钟`
  const h = Math.floor(m / 60)
  return `${h} 小时 ${m % 60} 分`
})

const topArtists = computed(() => {
  const m = new Map<string, { name: string; plays: number; cover: string | null }>()
  for (const item of lib.topTracks) {
    const k = item.track.artist
    const cur = m.get(k) ?? { name: k, plays: 0, cover: item.track.coverUrl }
    cur.plays += item.count
    if (!cur.cover) cur.cover = item.track.coverUrl
    m.set(k, cur)
  }
  return [...m.values()].sort((a, b) => b.plays - a.plays).slice(0, 5)
})

const last7Days = computed(() => {
  const out: { label: string; sec: number; pct: number }[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    out.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, sec: lib.stats.dailySeconds[key] ?? 0, pct: 0 })
  }
  const max = Math.max(60, ...out.map((x) => x.sec))
  out.forEach((x) => { x.pct = Math.round((x.sec / max) * 100) })
  return out
})

const topList = computed(() => lib.topTracks.slice(0, 10))
const topTracksOnly = computed(() => topList.value.map((x) => x.track))

function resetStats() {
  if (!confirm('确认清空所有个人播放统计数据？')) return
  lib.clearStats()
  toast('已清空个人播放统计')
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <button class="back" @click="$router.back()"><Icon name="back" :size="22" />资料库</button>
      <button v-if="lib.totalPlays > 0 || listenMinutes > 0" class="link danger" @click="resetStats">清空统计</button>
    </div>
    <h1 class="h1">个人播放统计</h1>

    <section class="summary-grid" aria-label="听歌总览">
      <div class="scard">
        <small>累计收听时长</small>
        <b>{{ listenDisplay }}</b>
      </div>
      <div class="scard">
        <small>累计播放次数</small>
        <b>{{ lib.totalPlays }} 次</b>
      </div>
      <div class="scard">
        <small>喜爱曲目</small>
        <b>{{ lib.favorites.length }} 首</b>
      </div>
      <div class="scard">
        <small>离线已缓存</small>
        <b>{{ lib.offlineIds.length }} 首</b>
      </div>
    </section>

    <section class="chart-box">
      <h3 class="sec" style="margin-top:0">近 7 天收听趋势</h3>
      <div class="bars">
        <div v-for="d in last7Days" :key="d.label" class="bar-col">
          <div class="bar-track">
            <div class="bar-fill" :style="{ height: Math.max(4, d.pct) + '%' }" :title="`${Math.round(d.sec / 60)} 分钟`" />
          </div>
          <small class="bar-min">{{ Math.round(d.sec / 60) }}m</small>
          <span class="bar-day">{{ d.label }}</span>
        </div>
      </div>
    </section>

    <section v-if="topArtists.length">
      <h3 class="sec">最常听的艺人</h3>
      <div class="artist-strip">
        <RouterLink v-for="ar in topArtists" :key="ar.name" class="ar-pill" :to="{ name: 'artist', params: { name: ar.name } }">
          <Artwork :src="ar.cover" :radius="999" style="width:42px;flex:none;border-radius:50%" />
          <div>
            <b>{{ ar.name }}</b>
            <small>{{ ar.plays }} 次播放</small>
          </div>
        </RouterLink>
      </div>
    </section>

    <section>
      <div class="sec-row">
        <h3 class="sec">最常播放单曲 Top 10</h3>
        <button v-if="topTracksOnly.length" class="link" @click="player.playList(topTracksOnly, 0)">全部播放</button>
      </div>
      <div v-if="topList.length" class="top-list">
        <button
          v-for="(item, i) in topList"
          :key="item.track.id"
          class="trow"
          @click="player.playList(topTracksOnly, i)"
        >
          <span class="rank">{{ i + 1 }}</span>
          <Artwork :src="item.track.coverUrl" style="width:46px;flex:none" :radius="6" />
          <div class="tmeta">
            <b>{{ item.track.title }}</b>
            <small>{{ item.track.artist }}</small>
          </div>
          <span class="tcnt">{{ item.count }} 次</span>
        </button>
      </div>
      <p v-else class="empty">还没有播放记录，听几首歌再回来看看吧</p>
    </section>
  </div>
</template>

<style scoped>
.topbar { display: flex; justify-content: space-between; align-items: center; }
.link { color: var(--accent); font-size: 15px; font-weight: 600; }
.link.danger { color: #ff3b30; }
.h1 { font-size: 34px; margin: 4px 0 16px; }
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 720px) { .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.scard {
  background: var(--bg-card);
  border-radius: 16px;
  padding: 16px;
  box-shadow: 0 0 0 .5px var(--sep);
}
.scard small { display: block; font-size: 12px; color: var(--label-2); margin-bottom: 6px; }
.scard b { font-size: 22px; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
.chart-box {
  margin-top: 20px;
  background: var(--bg-card);
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 0 0 .5px var(--sep);
}
.bars {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 10px;
  align-items: end;
  height: 150px;
  margin-top: 12px;
}
.bar-col { display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; }
.bar-track { flex: 1; width: 100%; max-width: 34px; background: var(--fill); border-radius: 8px; display: flex; align-items: flex-end; overflow: hidden; }
.bar-fill { width: 100%; border-radius: 8px; background: linear-gradient(180deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #fff)); transition: height .35s ease; }
.bar-min { font-size: 10px; color: var(--label-2); font-variant-numeric: tabular-nums; }
.bar-day { font-size: 11px; color: var(--label-2); }
.artist-strip { display: flex; gap: 10px; flex-wrap: wrap; }
.ar-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px 8px 8px;
  border-radius: 999px;
  background: var(--bg-card);
  box-shadow: 0 0 0 .5px var(--sep);
  text-decoration: none;
}
.ar-pill b { display: block; font-size: 14px; }
.ar-pill small { display: block; font-size: 12px; color: var(--label-2); }
.sec-row { display: flex; align-items: baseline; justify-content: space-between; }
.top-list { display: flex; flex-direction: column; }
.trow {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 6px;
  border-bottom: .5px solid var(--sep);
  text-align: left;
  border-radius: 8px;
}
.trow:hover { background: var(--fill); }
.rank { width: 24px; text-align: center; font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
.tmeta { flex: 1; min-width: 0; }
.tmeta b, .tmeta small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tmeta b { font-size: 15px; }
.tmeta small { font-size: 12px; color: var(--label-2); margin-top: 2px; }
.tcnt { font-size: 13px; font-weight: 600; color: var(--label-2); font-variant-numeric: tabular-nums; }
.empty { text-align: center; color: var(--label-2); padding: 36px 0; }
</style>
