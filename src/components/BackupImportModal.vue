<script setup lang="ts">
import { ref } from 'vue'
import type { BackupConflictStrategy, BackupValidationResult } from '../lib/backup'
import Icon from './Icon.vue'

defineProps<{ result: BackupValidationResult }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'confirm', strategy: BackupConflictStrategy): void
}>()

const strategy = ref<BackupConflictStrategy>('merge')
const strategies: { id: BackupConflictStrategy; title: string; desc: string }[] = [
  { id: 'merge', title: '合并去重（推荐）', desc: '保留本地所有收藏与歌单，同名歌单自动合并曲目并去重' },
  { id: 'keep_both', title: '保留副本', desc: '不改动原同名歌单，将冲突歌单另存为「歌单名 (导入)」' },
  { id: 'overwrite', title: '覆盖本地数据', desc: '用导入的备份文件完全替换当前收藏、最近播放与歌单' },
]
</script>

<template>
  <div class="bm-mask" role="dialog" aria-modal="true" aria-label="备份导入校验与冲突处理" @click.self="emit('close')">
    <div class="bm-card glass">
      <header class="bm-head">
        <h2>备份导入校验</h2>
        <button class="icon-btn" aria-label="关闭" @click="emit('close')"><Icon name="close" :size="18" /></button>
      </header>

      <div class="bm-body">
        <div v-if="!result.ok" class="bm-err" role="alert">
          <b>校验未通过</b>
          <p>{{ result.error }}</p>
        </div>

        <template v-else-if="result.data">
          <div class="bm-summary">
            <div class="stat"><b>{{ result.data.favorites.length }}</b><small>喜爱歌曲</small></div>
            <div class="stat"><b>{{ result.data.playlists.length }}</b><small>自定义歌单</small></div>
            <div class="stat"><b>{{ result.data.recents.length }}</b><small>最近播放</small></div>
          </div>

          <div v-if="result.warnings.length" class="bm-warn">
            <b>校验提示</b>
            <ul>
              <li v-for="(w, i) in result.warnings" :key="i">{{ w }}</li>
            </ul>
          </div>

          <div v-if="result.conflicts.length" class="bm-conflict">
            <b>检测到 {{ result.conflicts.length }} 个同名歌单冲突</b>
            <ul>
              <li v-for="c in result.conflicts" :key="c.name">
                「{{ c.name }}」：本地 {{ c.localCount }} 首 ↔ 导入 {{ c.incomingCount }} 首
              </li>
            </ul>
          </div>

          <div class="bm-sec">导入与冲突处理方式</div>
          <div class="bm-opts">
            <button
              v-for="opt in strategies"
              :key="opt.id"
              class="bm-opt"
              :class="{ on: strategy === opt.id, danger: opt.id === 'overwrite' }"
              @click="strategy = opt.id"
            >
              <span class="radio"><i v-if="strategy === opt.id" /></span>
              <div>
                <b>{{ opt.title }}</b>
                <small>{{ opt.desc }}</small>
              </div>
            </button>
          </div>
        </template>
      </div>

      <footer class="bm-foot">
        <button class="bm-btn ghost" @click="emit('close')">取消</button>
        <button v-if="result.ok" class="bm-btn primary" @click="emit('confirm', strategy)">确认导入</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.bm-mask {
  position: fixed;
  inset: 0;
  z-index: 98;
  background: rgba(0, 0, 0, .55);
  display: grid;
  place-items: center;
  padding: 16px;
}
.bm-card {
  width: 100%;
  max-width: 480px;
  max-height: 86dvh;
  border-radius: 18px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.bm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: .5px solid var(--sep);
}
.bm-head h2 { margin: 0; font-size: 18px; }
.bm-body {
  padding: 14px 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.bm-err {
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(255, 59, 48, .14);
  color: #d92b4b;
}
.bm-err p { margin: 4px 0 0; font-size: 14px; }
.bm-summary {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.stat {
  background: var(--fill);
  border-radius: 12px;
  padding: 12px 8px;
  text-align: center;
}
.stat b { display: block; font-size: 22px; color: var(--accent); font-variant-numeric: tabular-nums; }
.stat small { font-size: 12px; color: var(--label-2); }
.bm-warn, .bm-conflict {
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
}
.bm-warn { background: rgba(255, 149, 0, .14); }
.bm-conflict { background: rgba(47, 127, 224, .12); }
.bm-warn ul, .bm-conflict ul { margin: 6px 0 0; padding-left: 18px; color: var(--label-2); }
.bm-sec { font-size: 13px; font-weight: 700; color: var(--label-2); margin-top: 2px; }
.bm-opts { display: flex; flex-direction: column; gap: 8px; }
.bm-opt {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--fill);
  text-align: left;
  border: 1.5px solid transparent;
}
.bm-opt.on { border-color: var(--accent); background: var(--accent-soft); }
.bm-opt.danger.on { border-color: #ff3b30; background: rgba(255, 59, 48, .12); }
.bm-opt b { display: block; font-size: 14px; color: var(--label); }
.bm-opt small { display: block; font-size: 12px; color: var(--label-2); margin-top: 2px; line-height: 1.4; }
.radio {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid var(--label-2);
  display: grid;
  place-items: center;
  flex: none;
  margin-top: 2px;
}
.bm-opt.on .radio { border-color: var(--accent); }
.bm-opt.danger.on .radio { border-color: #ff3b30; }
.radio i { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.bm-opt.danger.on .radio i { background: #ff3b30; }
.bm-foot {
  display: flex;
  gap: 10px;
  padding: 12px 18px;
  border-top: .5px solid var(--sep);
}
.bm-btn {
  flex: 1;
  padding: 11px 14px;
  border-radius: 11px;
  font-weight: 600;
  font-size: 15px;
}
.bm-btn.ghost { background: var(--fill); color: var(--label); }
.bm-btn.primary { background: var(--accent); color: #fff; }
</style>
