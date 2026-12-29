/**
 * 跨浏览器兼容性辅助（Chrome / Edge / Firefox / Safari / 移动端浏览器）：
 * - safeUuid: 兼容无 crypto.randomUUID 的旧版 Safari 或非 HTTPS 局域网调试环境
 * - safeCopyText: 优先使用 Clipboard API，不支持时降级至 textarea + execCommand
 * - detectBrowserLabel: 识别当前浏览器内核与平台，便于缓存中心诊断展示
 */
export function safeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16)
    crypto.getRandomValues(buf)
    buf[6] = (buf[6] & 0x0f) | 0x40
    buf[8] = (buf[8] & 0x3f) | 0x80
    const hex = [...buf].map((b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export async function safeCopyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch { /* 降级 */ }
  }
  if (typeof document === 'undefined') return false
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    ta.style.pointerEvents = 'none'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function detectBrowserLabel(uaInput?: string): string {
  const ua = uaInput ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  if (!ua) return '未知浏览器'
  const platform = /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac OS X/i.test(ua)
        ? 'macOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop'
  if (/Edg\//i.test(ua)) return `Microsoft Edge (${platform})`
  if (/Firefox\/|FxiOS\//i.test(ua)) return `Mozilla Firefox (${platform})`
  if (/Chrome\/|CriOS\//i.test(ua)) return `Google Chrome (${platform})`
  if (/Safari\//i.test(ua)) return `Apple Safari (${platform})`
  return `Web Browser (${platform})`
}
