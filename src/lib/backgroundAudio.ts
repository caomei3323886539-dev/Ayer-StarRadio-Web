/**
 * 浏览器后台播放兼容性辅助：
 * - 同步 MediaSession playbackState 与锁屏播放进度条 (setPositionState)
 * - 监测当前浏览器的后台播放、离线缓存与持久化存储能力
 */
export interface BackgroundCapabilityReport {
  mediaSession: boolean
  positionState: boolean
  serviceWorker: boolean
  cacheStorage: boolean
  indexedDB: boolean
  webAudio: boolean
  storageEstimate: boolean
  wakeKeepHint: string
}

export function syncMediaPlaybackState(playing: boolean, hasTrack: boolean) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  try {
    navigator.mediaSession.playbackState = !hasTrack ? 'none' : playing ? 'playing' : 'paused'
  } catch { /* 忽略旧浏览器 */ }
}

export function syncMediaPositionState(duration: number, position: number, playbackRate = 1) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  const ms = navigator.mediaSession
  if (typeof ms.setPositionState !== 'function') return
  if (!Number.isFinite(duration) || duration <= 0) return
  const safePos = Math.max(0, Math.min(duration, Number.isFinite(position) ? position : 0))
  const safeRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1
  try {
    ms.setPositionState({ duration, position: safePos, playbackRate: safeRate })
  } catch { /* 忽略范围误差 */ }
}

export function probeBackgroundPlaybackSupport(): BackgroundCapabilityReport {
  const hasNav = typeof navigator !== 'undefined'
  const hasWin = typeof window !== 'undefined'
  const mediaSession = hasNav && 'mediaSession' in navigator
  const positionState = mediaSession && typeof navigator.mediaSession.setPositionState === 'function'
  const serviceWorker = hasNav && 'serviceWorker' in navigator
  const cacheStorage = typeof caches !== 'undefined'
  const indexedDB = typeof globalThis.indexedDB !== 'undefined'
  const webAudio = hasWin && ('AudioContext' in window || 'webkitAudioContext' in window)
  const storageEstimate = hasNav && Boolean(navigator.storage && typeof navigator.storage.estimate === 'function')

  const ua = hasNav ? navigator.userAgent : ''
  let wakeKeepHint = '桌面浏览器切标签页与最小化均支持稳定后台播放与系统媒体键控制。'
  if (/iPhone|iPad|iPod/i.test(ua)) {
    wakeKeepHint = 'iOS Safari 建议将应用「添加到主屏幕」以获得更稳定的锁屏与后台切歌体验。'
  } else if (/Android/i.test(ua)) {
    wakeKeepHint = 'Android 浏览器支持锁屏通知栏控制；若遇系统省电中断，请关闭浏览器后台电池优化。'
  }

  return {
    mediaSession,
    positionState,
    serviceWorker,
    cacheStorage,
    indexedDB,
    webAudio,
    storageEstimate,
    wakeKeepHint,
  }
}
