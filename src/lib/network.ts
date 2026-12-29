import { ref } from 'vue'
import { toast } from '../ui'

/** 全局网络在线状态监听：断网与恢复时主动提示用户 */
export const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)

let bound = false

export function initNetworkMonitor(onReconnect?: () => void) {
  if (bound || typeof window === 'undefined') return
  bound = true
  isOnline.value = navigator.onLine

  window.addEventListener('offline', () => {
    isOnline.value = false
    toast('网络已断开，当前仅可播放已下载与本机音乐')
  })

  window.addEventListener('online', () => {
    const wasOffline = !isOnline.value
    isOnline.value = true
    if (wasOffline) {
      toast('网络连接已恢复')
      onReconnect?.()
    }
  })
}
