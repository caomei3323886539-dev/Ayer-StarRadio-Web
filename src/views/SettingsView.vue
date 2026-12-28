<script setup lang="ts">
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { SKINS, useSettings } from '../stores/settings'
import { toast } from '../ui'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const player = usePlayer()
const s = useSettings()

function pickSkin(id: string, ok: boolean) {
  if (!ok) return toast('更多艾耶尔角色主题正在制作中')
  s.skin = id
}
function exportData() {
  const blob = new Blob([lib.exportJson()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `ayer-starradio-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}
async function importData(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  try { lib.importJson(await f.text()); toast('导入成功，已自动合并去重') } catch { toast('文件格式不正确') }
}
</script>

<template>
  <div class="page">
    <button class="back" @click="$router.back()"><Icon name="back" :size="22" />返回</button>
    <h1 class="h1">设置</h1>

    <h4 class="gh">角色皮肤</h4>
    <div class="skins">
      <button v-for="k in SKINS" :key="k.id" class="skin" :class="{ on: s.skin === k.id, off: !k.available }" @click="pickSkin(k.id, k.available)">
        <div class="sw" :style="{ background: `linear-gradient(135deg, ${k.colors.join(',')})` }"><span class="dot" :style="{ background: k.accent }" /></div>
        <div class="sn">{{ k.name }}</div><div class="ss">{{ k.subtitle }}</div>
      </button>
    </div>

    <h4 class="gh">外观</h4>
    <div class="group">
      <div class="seg">
        <button v-for="[v, l] in [['auto', '自动'], ['light', '浅色'], ['dark', '深色']]" :key="v" :class="{ on: s.appearance === v }" @click="s.appearance = v as never">{{ l }}</button>
      </div>
      <div class="cell"><span>歌词字号</span>
        <div class="seg small"><button v-for="[v, l] in [['s', '小'], ['m', '标准'], ['l', '大']]" :key="v" :class="{ on: s.lyricSize === v }" @click="s.lyricSize = v as never">{{ l }}</button></div>
      </div>
    </div>

    <h4 class="gh">播放</h4>
    <div class="group">
      <div class="cell"><span>播放倍速</span>
        <div class="seg small"><button v-for="r in [0.75, 1, 1.25, 1.5]" :key="r" :class="{ on: player.rate === r }" @click="player.rate = r">{{ r }}x</button></div>
      </div>
      <div class="cell"><span>睡眠定时</span><span class="val">{{ player.sleepEndOfTrack ? '本曲结束后停止' : player.sleepAt ? new Date(player.sleepAt).toLocaleTimeString().slice(0, 5) + ' 停止' : '关闭' }}</span></div>
    </div>

    <h4 class="gh">数据</h4>
    <div class="group">
      <button class="cell" @click="lib.refresh().then(() => toast('曲库已同步'))"><span>同步曲库</span><span class="val">{{ lib.tracks.length }} 首</span></button>
      <button class="cell" @click="exportData"><span>导出备份（JSON）</span><Icon name="share" :size="18" /></button>
      <label class="cell"><span>导入备份（兼容 Android 版）</span><Icon name="plus" :size="18" /><input type="file" accept=".json,application/json" hidden @change="importData" /></label>
    </div>

    <p class="about">星音电台 · Ayer StarRadio Web v0.1.0<br />Vue 3 · Apple Music 风格</p>
  </div>
</template>

<style scoped>
.h1 { font-size: 34px; margin: 4px 0 12px; }
.gh { margin: 22px 16px 6px; font-size: 13px; font-weight: 400; color: var(--label-2); }
.group { background: var(--bg-elev); border-radius: 12px; overflow: hidden; }
.cell { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; font-size: 17px; color: var(--label); border-bottom: .5px solid var(--sep); cursor: pointer; text-align: left; }
.cell:last-child { border-bottom: 0; }
.val { color: var(--label-2); }
.seg { display: flex; background: var(--fill); border-radius: 9px; padding: 2px; margin: 10px 16px; }
.seg.small { margin: 0; }
.seg button { flex: 1; white-space: nowrap; padding: 6px 12px; border-radius: 7px; font-size: 14px; color: var(--label); }
.seg button.on { background: var(--bg-elev); box-shadow: 0 1px 4px #0002; font-weight: 600; }
.skins { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }
.skin { text-align: left; background: var(--bg-elev); border-radius: 12px; padding: 10px; border: 2px solid transparent; }
.skin.on { border-color: var(--accent); }
.skin.off { opacity: .55; }
.sw { height: 70px; border-radius: 8px; position: relative; }
.dot { position: absolute; right: 8px; bottom: 8px; width: 14px; height: 14px; border-radius: 50%; border: 2px solid #fff; }
.sn { font-weight: 600; margin-top: 8px; font-size: 15px; } .ss { font-size: 12px; color: var(--label-2); }
.about { text-align: center; color: var(--label-3); font-size: 12px; margin: 30px 0; line-height: 1.8; }
</style>
