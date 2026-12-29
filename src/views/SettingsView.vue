<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useLibrary } from '../stores/library'
import { usePlayer } from '../stores/player'
import { SKINS, useSettings } from '../stores/settings'
import { PRESETS } from '../lib/effects'
import { cacheSize } from '../lib/offline'
import { validateBackupJson, type BackupConflictStrategy, type BackupValidationResult } from '../lib/backup'
import { toast } from '../ui'
import Icon from '../components/Icon.vue'
import BackupImportModal from '../components/BackupImportModal.vue'

const lib = useLibrary()
const player = usePlayer()
const s = useSettings()
const bytes = ref(0)
const pendingBackup = ref<BackupValidationResult | null>(null)

async function refreshCacheSize() {
  bytes.value = await cacheSize().catch(() => 0)
}
onMounted(refreshCacheSize)

const fmtSize = (b: number) => (b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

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
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (!f) return
  const text = await f.text()
  input.value = ''
  pendingBackup.value = validateBackupJson(text, lib.playlists)
}
function confirmImport(strategy: BackupConflictStrategy) {
  if (!pendingBackup.value?.data) return
  lib.applyValidatedBackup(pendingBackup.value.data, strategy)
  const label = { merge: '已合并去重', keep_both: '已保留副本导入', overwrite: '已覆盖本地数据' }[strategy]
  pendingBackup.value = null
  toast(`备份导入成功（${label}）`)
}
async function importLocalMusic(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files?.length) return
  const n = await lib.importLocal([...files])
  toast(n ? `成功导入 ${n} 首本机音乐` : '未识别到音频文件')
}
async function wipeCache() {
  await lib.clearDownloads()
  await refreshCacheSize()
  toast('离线音频缓存已清理')
}
</script>

<template>
  <div class="page">
    <button class="back" @click="$router.back()"><Icon name="back" :size="22" />返回</button>
    <h1 class="h1">设置</h1>

    <h4 class="gh">角色皮肤主题</h4>
    <div class="skins">
      <button v-for="k in SKINS" :key="k.id" class="skin" :class="{ on: s.skin === k.id, off: !k.available }" @click="pickSkin(k.id, k.available)">
        <div class="sw" :style="{ background: s.isDark ? k.dark.bannerGradient : k.light.bannerGradient }">
          <span class="sw-badge">{{ k.badge }}</span>
          <span class="dot" :style="{ background: k.accent }" />
        </div>
        <div class="sn">{{ k.name }}</div>
        <div class="ss">{{ k.subtitle }}</div>
      </button>
    </div>

    <h4 class="gh">外观、动态取色与歌词</h4>
    <div class="group">
      <div class="seg">
        <button v-for="[v, l] in [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']]" :key="v" :class="{ on: s.appearance === v }" @click="s.appearance = v as never">{{ l }}</button>
      </div>
      <div class="cell">
        <span>封面动态取色背景</span>
        <div class="seg small">
          <button :class="{ on: s.dynamicTheme }" @click="s.dynamicTheme = true">开启</button>
          <button :class="{ on: !s.dynamicTheme }" @click="s.dynamicTheme = false">关闭</button>
        </div>
      </div>
      <div class="cell">
        <span>播放页样式</span>
        <div class="seg small">
          <button :class="{ on: !player.vinyl }" @click="player.vinyl = false">方形封面</button>
          <button :class="{ on: player.vinyl }" @click="player.vinyl = true">黑胶唱片</button>
        </div>
      </div>
      <div class="cell">
        <span>歌词语言模式</span>
        <div class="seg small">
          <button v-for="[v, l] in [['bilingual', '双语'], ['original', '仅原文'], ['translation', '仅译文']]" :key="v" :class="{ on: s.lyricMode === v }" @click="s.lyricMode = v as never">{{ l }}</button>
        </div>
      </div>
      <div class="cell">
        <span>歌词字号</span>
        <div class="seg small"><button v-for="[v, l] in [['s', '小'], ['m', '标准'], ['l', '大']]" :key="v" :class="{ on: s.lyricSize === v }" @click="s.lyricSize = v as never">{{ l }}</button></div>
      </div>
    </div>

    <h4 class="gh">音效与播放</h4>
    <div class="group">
      <div class="cell">
        <span>音效预设</span>
        <div class="seg small wrap">
          <button v-for="pr in PRESETS" :key="pr.id" :class="{ on: player.preset === pr.id }" @click="player.preset = pr.id">{{ pr.name }}</button>
        </div>
      </div>
      <div class="cell">
        <span>播放倍速</span>
        <div class="seg small"><button v-for="r in [0.75, 1, 1.25, 1.5]" :key="r" :class="{ on: player.rate === r }" @click="player.rate = r">{{ r }}x</button></div>
      </div>
      <div class="cell"><span>睡眠定时</span><span class="val">{{ player.sleepEndOfTrack ? '本曲结束后停止' : player.sleepAt ? new Date(player.sleepAt).toLocaleTimeString().slice(0, 5) + ' 停止' : '关闭' }}</span></div>
    </div>

    <h4 class="gh">离线缓存、数据与 PWA</h4>
    <div class="group">
      <RouterLink to="/cache" class="cell link-cell">
        <span>缓存与数据管理中心（含 CDN 健康与兼容检测）</span>
        <Icon name="chevronRight" :size="18" class="val" />
      </RouterLink>
      <RouterLink to="/collection/offline" class="cell link-cell">
        <span>已离线缓存曲目</span>
        <span class="val">{{ lib.offlineIds.length }} 首 · {{ fmtSize(bytes) }}</span>
      </RouterLink>
      <button class="cell" @click="wipeCache">
        <span>清理离线音频缓存</span>
        <Icon name="trash" :size="18" class="val" />
      </button>
      <label class="cell">
        <span>导入本机音乐（支持同名 .lrc 歌词）</span>
        <span class="val">{{ lib.localTracks.length }} 首 <Icon name="folder" :size="18" style="vertical-align:-3px;margin-left:4px" /></span>
        <input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg,.aac,.opus,.lrc" hidden @change="importLocalMusic" />
      </label>
    </div>

    <h4 class="gh">曲库与备份互通</h4>
    <div class="group">
      <button class="cell" @click="lib.refresh({ notify: true }).then(() => refreshCacheSize())"><span>同步线上曲库</span><span class="val">{{ lib.tracks.length }} 首</span></button>
      <button class="cell" @click="exportData"><span>导出收藏与歌单备份（JSON）</span><Icon name="share" :size="18" /></button>
      <label class="cell"><span>导入备份（支持校验与冲突处理）</span><Icon name="plus" :size="18" /><input type="file" accept=".json,application/json" hidden @change="importData" /></label>
    </div>

    <p class="about">星音电台 · Ayer StarRadio Web v1.0.0<br />Vue 3 · 正式稳定版 · PWA 桌面级音乐体验</p>

    <BackupImportModal
      v-if="pendingBackup"
      :result="pendingBackup"
      @close="pendingBackup = null"
      @confirm="confirmImport"
    />
  </div>
</template>

<style scoped>
.h1 { font-size: 34px; margin: 4px 0 12px; }
.gh { margin: 22px 16px 6px; font-size: 13px; font-weight: 500; color: var(--label-2); }
.group { background: var(--bg-card); border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 .5px var(--sep); }
.cell { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; font-size: 16px; color: var(--label); border-bottom: .5px solid var(--sep); cursor: pointer; text-align: left; text-decoration: none; }
.cell:last-child { border-bottom: 0; }
.val { color: var(--label-2); font-size: 15px; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; flex: none; }
.seg { display: flex; background: var(--fill); border-radius: 9px; padding: 2px; margin: 10px 16px; }
.seg.small { margin: 0; flex-wrap: wrap; }
.seg button { flex: 1; white-space: nowrap; padding: 6px 11px; border-radius: 7px; font-size: 13px; color: var(--label); }
.seg button.on { background: var(--bg-elev); box-shadow: 0 1px 4px #0002; font-weight: 600; }
.skins { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 12px; }
.skin { text-align: left; background: var(--bg-card); border-radius: 14px; padding: 10px; border: 2px solid transparent; box-shadow: 0 0 0 .5px var(--sep); }
.skin.on { border-color: var(--accent); }
.skin.off { opacity: .65; }
.sw { height: 76px; border-radius: 10px; position: relative; box-shadow: inset 0 0 0 .5px var(--sep); overflow: hidden; padding: 8px; }
.sw-badge { display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(0, 0, 0, .28); color: #fff; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.dot { position: absolute; right: 8px; bottom: 8px; width: 14px; height: 14px; border-radius: 50%; border: 2px solid #fff; }
.sn { font-weight: 600; margin-top: 8px; font-size: 15px; } .ss { font-size: 12px; color: var(--label-2); }
.about { text-align: center; color: var(--label-3); font-size: 12px; margin: 30px 0; line-height: 1.8; }
</style>
