<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useLibrary } from '../stores/library'
import { ASSET_BASES, CATALOG_BASES } from '../lib/catalog'
import { getCdnHealthSnapshot, resetCdnHealth } from '../lib/cdnHealth'
import { clearCoverCache } from '../lib/coverCache'
import { clearCatalogSnapshot, formatBytes, inspectStorageOverview, type StorageOverview } from '../lib/db'
import { probeBackgroundPlaybackSupport } from '../lib/backgroundAudio'
import { applyAppUpdate, canInstallPwa, checkAppUpdate, isIosBrowser, isPwaInstalled, promptPwaInstall, updateAvailable } from '../lib/pwa'
import { buildDiagnosticReport, clearLogs, logEntries } from '../lib/logger'
import { detectBrowserLabel, safeCopyText } from '../lib/compat'
import { toast } from '../ui'
import Icon from '../components/Icon.vue'

const lib = useLibrary()
const overview = ref<StorageOverview | null>(null)
const checking = ref(false)
const cdnTick = ref(0)

const allBases = [...new Set([...CATALOG_BASES, ...ASSET_BASES])]
const cdnNodes = computed(() => {
  void cdnTick.value
  return getCdnHealthSnapshot(allBases)
})
const bgReport = probeBackgroundPlaybackSupport()
const browserLabel = detectBrowserLabel()
const errorCount = computed(() => logEntries.value.filter((e) => e.level === 'error').length)
const warnCount = computed(() => logEntries.value.filter((e) => e.level === 'warn').length)

const quotaPct = computed(() => {
  if (!overview.value?.quotaBytes) return 0
  return Math.min(100, Math.round((overview.value.usageBytes / overview.value.quotaBytes) * 1000) / 10)
})

async function reload() {
  overview.value = await inspectStorageOverview()
  cdnTick.value++
}
onMounted(reload)

async function wipeAudio() {
  if (!confirm('确认清空全部已下载的离线音频缓存？')) return
  await lib.clearDownloads()
  await reload()
  toast('离线音频缓存已清空')
}

async function wipeCovers() {
  await clearCoverCache()
  await reload()
  toast('封面图片缓存已清空')
}

async function wipeCatalogSnap() {
  await clearCatalogSnapshot()
  await reload()
  toast('本地曲库目录快照已清除')
}

async function syncCatalogNow() {
  await lib.refresh({ notify: true })
  await reload()
}

async function wipeLocalMusic() {
  if (!lib.localTracks.length) return toast('本机音乐库已为空')
  if (!confirm(`确认从浏览器 IndexedDB 中清空全部 ${lib.localTracks.length} 首本机音乐？`)) return
  await lib.clearAllLocal()
  await reload()
  toast('本机音乐库已清空')
}

function resetCdns() {
  resetCdnHealth()
  cdnTick.value++
  toast('已重置全部线路健康状态')
}

async function doCheckUpdate() {
  checking.value = true
  try {
    const found = await checkAppUpdate()
    if (found) toast('发现新版本，可点击上方按钮立即更新')
    else toast('当前已是最新版本 (v1.0.0)')
  } finally {
    checking.value = false
  }
}

async function doInstall() {
  const res = await promptPwaInstall()
  if (res === 'unavailable') toast('请在浏览器地址栏右侧点击安装应用图标')
}

async function copyDiagnostics() {
  const json = buildDiagnosticReport({ browser: browserLabel, capabilities: bgReport, storage: overview.value })
  const ok = await safeCopyText(json)
  toast(ok ? '诊断日志已复制到剪贴板' : '复制失败，请尝试导出文件')
}

function exportDiagnostics() {
  const json = buildDiagnosticReport({ browser: browserLabel, capabilities: bgReport, storage: overview.value })
  const blob = new Blob([json], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `ayer-starradio-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  toast('已导出诊断报告 JSON')
}

function wipeLogs() {
  clearLogs()
  toast('运行日志已清空')
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <button class="back" @click="$router.back()"><Icon name="back" :size="22" />设置</button>
      <button class="link" @click="reload">刷新体检</button>
    </div>
    <h1 class="h1">缓存与数据管理中心</h1>

    <!-- 浏览器存储总览 -->
    <section v-if="overview" class="card-box">
      <div class="row-between">
        <div>
          <h3 class="box-title">浏览器存储总览</h3>
          <p class="box-sub">
            已用 {{ formatBytes(overview.usageBytes) }}
            <template v-if="overview.quotaBytes"> / 总配额 {{ formatBytes(overview.quotaBytes) }}（{{ quotaPct }}%）</template>
          </p>
        </div>
        <span class="tag-pill">偏好与配置 {{ formatBytes(overview.localStorageBytes) }}</span>
      </div>
      <div v-if="overview.quotaBytes" class="bar-bg">
        <div class="bar-fill" :style="{ width: Math.max(1, quotaPct) + '%' }" />
      </div>

      <div class="cache-grid">
        <div class="citem">
          <div class="ci-head"><b>离线音频缓存</b><span>{{ formatBytes(overview.audioCacheBytes) }}</span></div>
          <small>Cache Storage · {{ overview.audioCacheCount }} 个音频文件</small>
          <div class="ci-acts">
            <RouterLink to="/collection/offline" class="cbtn">查看已下载</RouterLink>
            <button class="cbtn danger" @click="wipeAudio">清空音频</button>
          </div>
        </div>

        <div class="citem">
          <div class="ci-head"><b>封面图片缓存</b><span>{{ formatBytes(overview.coverCacheBytes) }}</span></div>
          <small>Cache Storage · {{ overview.coverCacheCount }} 张已缓存封面</small>
          <div class="ci-acts">
            <button class="cbtn danger" @click="wipeCovers">清空封面缓存</button>
          </div>
        </div>

        <div class="citem">
          <div class="ci-head"><b>本地曲库目录缓存</b><span>{{ overview.catalogCount }} 首</span></div>
          <small>
            IndexedDB ·
            {{ overview.catalogSyncedAt ? `同步于 ${new Date(overview.catalogSyncedAt).toLocaleString()}` : '尚未缓存' }}
          </small>
          <div class="ci-acts">
            <button class="cbtn" @click="syncCatalogNow">立即同步</button>
            <button class="cbtn danger" @click="wipeCatalogSnap">清除快照</button>
          </div>
        </div>

        <div class="citem">
          <div class="ci-head"><b>IndexedDB 本机音乐</b><span>{{ formatBytes(overview.localTrackBytes) }}</span></div>
          <small>IndexedDB · {{ overview.localTrackCount }} 首导入音频</small>
          <div class="ci-acts">
            <RouterLink to="/collection/local" class="cbtn">管理曲目</RouterLink>
            <button class="cbtn danger" @click="wipeLocalMusic">清空本机库</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 多线路 CDN 健康与故障恢复 -->
    <section class="card-box">
      <div class="row-between">
        <div>
          <h3 class="box-title">多线路 CDN 健康与故障恢复</h3>
          <p class="box-sub">异常线路自动指数退避冷却，到期后自动恢复探测</p>
        </div>
        <button class="cbtn" @click="resetCdns">重置线路</button>
      </div>
      <div class="cdn-list">
        <div v-for="node in cdnNodes" :key="node.base" class="cdn-row">
          <span class="dot" :class="node.healthy ? 'ok' : 'cool'" />
          <div class="cdn-meta">
            <b>{{ node.label }}</b>
            <small>{{ node.base }}</small>
          </div>
          <span class="cdn-stat">
            <template v-if="!node.healthy">冷却中（失败 {{ node.failures }} 次）</template>
            <template v-else-if="node.lastLatencyMs != null">{{ node.lastLatencyMs }} ms</template>
            <template v-else>就绪</template>
          </span>
        </div>
      </div>
    </section>

    <!-- PWA 安装与版本更新 -->
    <section class="card-box">
      <h3 class="box-title">PWA 桌面应用与版本更新</h3>
      <div class="pwa-row">
        <div>
          <b>星音电台 Web v1.0.0 正式稳定版</b>
          <p class="box-sub">{{ isPwaInstalled ? '当前正以独立应用模式运行' : '可安装到桌面或主屏幕，享受原生窗口体验' }}</p>
        </div>
        <div class="ci-acts">
          <button v-if="updateAvailable" class="cbtn primary" @click="applyAppUpdate">立即更新版本</button>
          <button v-else class="cbtn" :disabled="checking" @click="doCheckUpdate">{{ checking ? '检查中…' : '检查更新' }}</button>
          <button v-if="!isPwaInstalled && (canInstallPwa || isIosBrowser)" class="cbtn primary" @click="doInstall">安装到桌面</button>
        </div>
      </div>
    </section>

    <!-- 浏览器后台播放兼容性体检 -->
    <section class="card-box">
      <div class="row-between">
        <div>
          <h3 class="box-title">浏览器后台播放与离线兼容性</h3>
          <p class="box-sub">{{ bgReport.wakeKeepHint }}</p>
        </div>
        <span class="tag-pill">{{ browserLabel }}</span>
      </div>
      <div class="cap-grid">
        <div class="cap" :class="{ ok: bgReport.mediaSession }"><span>Media Session 锁屏控制</span><b>{{ bgReport.mediaSession ? '支持' : '不支持' }}</b></div>
        <div class="cap" :class="{ ok: bgReport.positionState }"><span>锁屏进度条同步</span><b>{{ bgReport.positionState ? '支持' : '不支持' }}</b></div>
        <div class="cap" :class="{ ok: bgReport.serviceWorker }"><span>Service Worker 离线外壳</span><b>{{ bgReport.serviceWorker ? '支持' : '不支持' }}</b></div>
        <div class="cap" :class="{ ok: bgReport.cacheStorage }"><span>Cache Storage 音频缓存</span><b>{{ bgReport.cacheStorage ? '支持' : '不支持' }}</b></div>
        <div class="cap" :class="{ ok: bgReport.indexedDB }"><span>IndexedDB 本机曲库</span><b>{{ bgReport.indexedDB ? '支持' : '不支持' }}</b></div>
        <div class="cap" :class="{ ok: bgReport.webAudio }"><span>Web Audio 音效引擎</span><b>{{ bgReport.webAudio ? '支持' : '不支持' }}</b></div>
      </div>
    </section>

    <!-- 运行日志与错误诊断 -->
    <section class="card-box">
      <div class="row-between">
        <div>
          <h3 class="box-title">运行日志与错误诊断</h3>
          <p class="box-sub">已记录 {{ logEntries.length }} 条 · 错误 {{ errorCount }} · 警告 {{ warnCount }}</p>
        </div>
        <div class="ci-acts">
          <button class="cbtn" @click="copyDiagnostics">复制诊断报告</button>
          <button class="cbtn" @click="exportDiagnostics">导出 JSON</button>
          <button class="cbtn danger" @click="wipeLogs">清空日志</button>
        </div>
      </div>
      <div v-if="logEntries.length" class="log-list">
        <div v-for="entry in logEntries.slice(0, 12)" :key="entry.id" class="log-row" :class="entry.level">
          <span class="log-lvl">{{ entry.level.toUpperCase() }}</span>
          <span class="log-scope">{{ entry.scope }}</span>
          <span class="log-msg">{{ entry.message }}</span>
          <span class="log-ts">{{ new Date(entry.ts).toLocaleTimeString() }}</span>
        </div>
      </div>
      <p v-else class="box-sub" style="margin-top:10px">暂无运行异常或诊断记录。</p>
    </section>
  </div>
</template>

<style scoped>
.topbar { display: flex; justify-content: space-between; align-items: center; }
.link { color: var(--accent); font-size: 15px; font-weight: 600; }
.h1 { font-size: 32px; margin: 4px 0 16px; }
.card-box {
  background: var(--bg-card);
  border-radius: 16px;
  padding: 18px;
  margin-bottom: 16px;
  box-shadow: 0 0 0 .5px var(--sep);
}
.row-between { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.box-title { margin: 0; font-size: 17px; font-weight: 700; }
.box-sub { margin: 4px 0 0; font-size: 13px; color: var(--label-2); }
.tag-pill { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--fill); color: var(--label-2); font-weight: 600; }
.bar-bg { height: 7px; border-radius: 4px; background: var(--fill); overflow: hidden; margin: 12px 0 16px; }
.bar-fill { height: 100%; background: var(--accent); border-radius: 4px; }
.cache-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
@media (max-width: 680px) { .cache-grid { grid-template-columns: 1fr; } }
.citem { padding: 13px; border-radius: 12px; background: var(--fill); display: flex; flex-direction: column; gap: 6px; }
.ci-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.ci-head b { font-size: 15px; }
.ci-head span { font-size: 14px; font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; }
.citem small { font-size: 12px; color: var(--label-2); }
.ci-acts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
.cbtn { padding: 6px 11px; border-radius: 8px; background: var(--bg-elev); color: var(--accent); font-size: 13px; font-weight: 600; text-decoration: none; box-shadow: 0 0 0 .5px var(--sep); }
.cbtn.primary { background: var(--accent); color: #fff; box-shadow: none; }
.cbtn.danger { color: #ff3b30; }
.cdn-list { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
.cdn-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; background: var(--fill); }
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.dot.ok { background: #34c759; box-shadow: 0 0 8px rgba(52, 199, 89, .6); }
.dot.cool { background: #ff9500; }
.cdn-meta { flex: 1; min-width: 0; }
.cdn-meta b { display: block; font-size: 13px; }
.cdn-meta small { display: block; font-size: 11px; color: var(--label-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cdn-stat { font-size: 12px; font-weight: 600; color: var(--label-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pwa-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 10px; }
.cap-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
@media (max-width: 680px) { .cap-grid { grid-template-columns: 1fr; } }
.cap { display: flex; justify-content: space-between; align-items: center; padding: 9px 12px; border-radius: 10px; background: var(--fill); font-size: 13px; }
.cap b { color: #ff3b30; }
.cap.ok b { color: #34c759; }
.log-list { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
.log-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 8px; background: var(--fill); font-size: 12px; }
.log-lvl { font-weight: 700; font-size: 10px; padding: 2px 6px; border-radius: 5px; background: var(--bg-elev); color: var(--label-2); flex: none; }
.log-row.warn .log-lvl { color: #ff9500; }
.log-row.error .log-lvl { color: #ff3b30; }
.log-scope { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--label-2); flex: none; }
.log-msg { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.log-ts { font-size: 11px; color: var(--label-3); font-variant-numeric: tabular-nums; flex: none; }
</style>
