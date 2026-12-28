import { reactive } from 'vue'
import type { Track } from './lib/catalog'

export interface SheetAction { label: string; icon?: string; danger?: boolean; run: () => void }

/** 全局 UI 状态：操作菜单（Action Sheet）与 Toast */
export const ui = reactive({
  sheet: null as null | { title?: string; subtitle?: string; track?: Track; actions: SheetAction[] },
  toast: '' as string,
})

let tt: number | undefined
export function toast(msg: string) {
  ui.toast = msg
  clearTimeout(tt)
  tt = window.setTimeout(() => (ui.toast = ''), 1800)
}
export function openSheet(s: NonNullable<typeof ui.sheet>) { ui.sheet = s }
