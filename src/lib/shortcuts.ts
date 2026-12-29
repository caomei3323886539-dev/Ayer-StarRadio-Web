export interface ShortcutItem {
  keys: string
  desc: string
}

export const SHORTCUT_LIST: ShortcutItem[] = [
  { keys: 'Space / K', desc: '播放 / 暂停' },
  { keys: '← / →', desc: '快退 / 快进 5 秒' },
  { keys: 'Shift + ← / →', desc: '上一首 / 下一首' },
  { keys: '↑ / ↓', desc: '音量 +5% / -5%' },
  { keys: 'M', desc: '静音 / 恢复音量' },
  { keys: 'L', desc: '切换右侧歌词面板' },
  { keys: 'I', desc: '切换沉浸式歌词舞台' },
  { keys: 'Q', desc: '切换右侧待播清单' },
  { keys: 'S', desc: '切换随机播放' },
  { keys: 'R', desc: '切换循环模式' },
  { keys: 'F', desc: '喜爱 / 取消喜爱当前歌曲' },
  { keys: '/ 或 ⌘K / Ctrl+K', desc: '聚焦搜索框' },
  { keys: '?', desc: '打开 / 关闭快捷键说明' },
  { keys: 'Esc', desc: '关闭菜单、弹窗或面板' },
]

export interface ShortcutHandlers {
  togglePlay: () => void
  seekBy: (deltaSec: number) => void
  prev: () => void
  next: () => void
  volumeBy: (delta: number) => void
  toggleMute: () => void
  toggleLyrics: () => void
  toggleImmersive?: () => void
  toggleQueue: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  toggleFavorite: () => void
  focusSearch: () => void
  toggleHelp: () => void
  escape: () => void
}

/** 判断事件目标是否处于可输入控件中，避免打字时误触发单键快捷键 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (target.isContentEditable) return true
  return false
}

/** 处理全局键盘事件；命中快捷键时返回 true 并调用 preventDefault */
export function handleGlobalKeydown(e: KeyboardEvent, h: ShortcutHandlers): boolean {
  if (e.key === 'Escape') {
    h.escape()
    return true
  }

  // Cmd/Ctrl + K 随时聚焦搜索
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    h.focusSearch()
    return true
  }

  if (isEditableTarget(e.target)) return false
  if (e.altKey) return false

  const k = e.key.toLowerCase()

  if (e.key === '?' || (e.shiftKey && e.key === '/')) {
    e.preventDefault()
    h.toggleHelp()
    return true
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    h.focusSearch()
    return true
  }

  if (e.code === 'Space' || (k === 'k' && !e.ctrlKey && !e.metaKey)) {
    // 按钮或链接获得焦点按 Space 时保留原生激活行为，避免重复触发
    if (e.code === 'Space' && e.target instanceof HTMLElement && ['BUTTON', 'A'].includes(e.target.tagName)) {
      return false
    }
    e.preventDefault()
    h.togglePlay()
    return true
  }

  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    if (e.shiftKey || e.ctrlKey || e.metaKey) h.prev()
    else h.seekBy(-5)
    return true
  }
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    if (e.shiftKey || e.ctrlKey || e.metaKey) h.next()
    else h.seekBy(5)
    return true
  }
  if (e.key === 'ArrowUp' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    h.volumeBy(0.05)
    return true
  }
  if (e.key === 'ArrowDown' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    h.volumeBy(-0.05)
    return true
  }

  if (e.ctrlKey || e.metaKey) return false

  switch (k) {
    case 'm':
      e.preventDefault()
      h.toggleMute()
      return true
    case 'l':
      e.preventDefault()
      h.toggleLyrics()
      return true
    case 'i':
      e.preventDefault()
      h.toggleImmersive?.()
      return true
    case 'q':
      e.preventDefault()
      h.toggleQueue()
      return true
    case 's':
      e.preventDefault()
      h.toggleShuffle()
      return true
    case 'r':
      e.preventDefault()
      h.cycleRepeat()
      return true
    case 'f':
      e.preventDefault()
      h.toggleFavorite()
      return true
    default:
      return false
  }
}
