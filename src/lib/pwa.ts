import { ref } from 'vue'
import { toast } from '../ui'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const canInstallPwa = ref(false)
export const isPwaInstalled = ref(false)
export const isIosBrowser = ref(false)
export const updateAvailable = ref(false)
export const swRegistered = ref(false)

let deferredPrompt: BeforeInstallPromptEvent | null = null
let swReg: ServiceWorkerRegistration | null = null
let initialized = false

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const mq = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone)
  return mq || iosStandalone
}

export function initPwa() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  isPwaInstalled.value = detectStandalone()
  isIosBrowser.value = /iPad|iPhone|iPod/.test(navigator.userAgent) && !isPwaInstalled.value

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    canInstallPwa.value = true
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    canInstallPwa.value = false
    isPwaInstalled.value = true
    toast('星音电台已安装到桌面')
  })

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    })

    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        swReg = reg
        swRegistered.value = true
        if (reg.waiting) updateAvailable.value = true
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing
          if (!worker) return
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              updateAvailable.value = true
            }
          })
        })
      })
      .catch(() => {})
  }
}

/** 触发原生 PWA 安装对话框 */
export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> {
  if (isIosBrowser.value && !deferredPrompt) {
    toast('请点击浏览器底部分享按钮，选择「添加到主屏幕」')
    return 'ios'
  }
  if (!deferredPrompt) return 'unavailable'
  await deferredPrompt.prompt()
  const { outcome } = await deferredPrompt.userChoice
  if (outcome === 'accepted') {
    deferredPrompt = null
    canInstallPwa.value = false
  }
  return outcome
}

/** 手动检查 Service Worker 更新 */
export async function checkAppUpdate(): Promise<boolean> {
  if (!swReg) return false
  try {
    await swReg.update()
    if (swReg.waiting) {
      updateAvailable.value = true
      return true
    }
    return false
  } catch {
    return false
  }
}

/** 应用已下载的新版本 Service Worker 并平滑刷新 */
export function applyAppUpdate() {
  if (swReg?.waiting) {
    swReg.waiting.postMessage({ type: 'SKIP_WAITING' })
  } else {
    window.location.reload()
  }
}
