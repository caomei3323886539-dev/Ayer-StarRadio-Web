import { reactive } from 'vue'
import type { Track } from './lib/catalog'

export interface SheetAction { label: string; icon?: string; danger?: boolean; run: () => void }
export type RightPanelTab = 'lyrics' | 'queue'

export interface MenuPayload {
  title?: string
  subtitle?: string
  track?: Track
  actions: SheetAction[]
}

export interface ContextMenuPayload extends MenuPayload {
  x: number
  y: number
}

const PANEL_KEY = 'ayer:rightPanel'
function readInitialPanel(): RightPanelTab | null {
  try {
    const v = localStorage.getItem(PANEL_KEY)
    return v === 'lyrics' || v === 'queue' ? v : null
  } catch {
    return null
  }
}

/** 全局 UI 状态：操作菜单、桌面右键菜单、右侧面板、快捷键帮助与 Toast */
export const ui = reactive({
  sheet: null as null | MenuPayload,
  contextMenu: null as null | ContextMenuPayload,
  rightPanel: readInitialPanel() as RightPanelTab | null,
  immersiveLyrics: false,
  shortcutsOpen: false,
  toast: '' as string,
})

let tt: number | undefined
export function toast(msg: string) {
  ui.toast = msg
  clearTimeout(tt)
  tt = window.setTimeout(() => (ui.toast = ''), 2000)
}

export function openSheet(s: MenuPayload) {
  ui.contextMenu = null
  ui.sheet = s
}

export function openContextMenu(x: number, y: number, payload: MenuPayload) {
  ui.sheet = null
  ui.contextMenu = { ...payload, x, y }
}

export function closeMenus() {
  ui.sheet = null
  ui.contextMenu = null
}

export function setRightPanel(tab: RightPanelTab | null) {
  ui.rightPanel = tab
  try {
    if (tab) localStorage.setItem(PANEL_KEY, tab)
    else localStorage.removeItem(PANEL_KEY)
  } catch { /* 忽略 */ }
}

export function toggleRightPanel(tab: RightPanelTab) {
  setRightPanel(ui.rightPanel === tab ? null : tab)
}
