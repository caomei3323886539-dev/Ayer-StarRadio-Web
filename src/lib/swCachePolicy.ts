/**
 * Service Worker 缓存命名与清理策略（与 public/sw.js 保持严格一致）：
 * - 仅清理当前应用外壳的旧版缓存（ayer-web-shell-* 与历史遗留 ayer-web-v1）
 * - 严禁清理用户离线音频缓存（ayer-offline-audio-*）、封面缓存（ayer-cover-cache-*）或同源其他仓库缓存
 */
export const CURRENT_SHELL_CACHE = 'ayer-web-shell-v5'
export const SHELL_CACHE_PREFIX = 'ayer-web-shell-'
export const LEGACY_SHELL_CACHES = ['ayer-web-v1']
export const PROTECTED_AUDIO_CACHE_PREFIX = 'ayer-offline-audio-'
export const PROTECTED_COVER_CACHE_PREFIX = 'ayer-cover-cache-'

export function shouldDeleteSwCache(key: string, currentShellCache = CURRENT_SHELL_CACHE): boolean {
  if (!key || key === currentShellCache) return false
  if (key.startsWith(PROTECTED_AUDIO_CACHE_PREFIX)) return false
  if (key.startsWith(PROTECTED_COVER_CACHE_PREFIX)) return false
  return key.startsWith(SHELL_CACHE_PREFIX) || LEGACY_SHELL_CACHES.includes(key)
}

/**
 * 判断请求是否属于当前 Web 应用自身的作用域外壳资源，
 * 避免在共享 github.io 域名下误拦截兄弟仓库（如 /Ayer-StarRadio/）的页面与接口。
 */
export function isWithinSwScope(requestUrl: string, scopeUrl: string): boolean {
  try {
    const u = new URL(requestUrl)
    const s = new URL(scopeUrl)
    return u.origin === s.origin && u.pathname.startsWith(s.pathname)
  } catch {
    return false
  }
}
