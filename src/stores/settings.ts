import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

/** 角色皮肤：与 Android 端 CharacterSkinRegistry 保持一致 */
export interface Skin {
  id: string
  name: string
  subtitle: string
  colors: string[]
  accent: string
  available: boolean
}

export const SKINS: Skin[] = [
  { id: 'star_radio_default', name: '星音常态', subtitle: '冰蓝 · 银白 · 浅金 液态玻璃', colors: ['#EAF4FF', '#BFE0FF', '#7FB8F0'], accent: '#2F7FE0', available: true },
  { id: 'sletia', name: '斯蕾缇娅', subtitle: '紫金夜幕 · 深红蔷薇点缀', colors: ['#B0A8F1', '#8A72D0', '#4C327F'], accent: '#D92B4B', available: true },
  { id: 'coming_soon', name: '更多艾耶尔角色主题 · 敬请期待', subtitle: '预留扩展槽位', colors: ['#ffffff33', '#ffffff22', '#ffffff11'], accent: '#B9C6DA', available: false },
]

export type Appearance = 'auto' | 'light' | 'dark'

export const useSettings = defineStore('settings', () => {
  const skin = ref(localStorage.getItem('ayer:skin') || 'star_radio_default')
  const appearance = ref<Appearance>((localStorage.getItem('ayer:appearance') as Appearance) || 'auto')
  const lyricSize = ref<'s' | 'm' | 'l'>((localStorage.getItem('ayer:lyricSize') as 's') || 'm')

  watch([skin, appearance, lyricSize], () => {
    localStorage.setItem('ayer:skin', skin.value)
    localStorage.setItem('ayer:appearance', appearance.value)
    localStorage.setItem('ayer:lyricSize', lyricSize.value)
    apply()
  })

  function apply() {
    const s = SKINS.find((x) => x.id === skin.value) ?? SKINS[0]
    const root = document.documentElement
    root.dataset.skin = s.id
    root.dataset.appearance = appearance.value
    root.style.setProperty('--accent', s.accent)
    root.style.setProperty('--skin-1', s.colors[0])
    root.style.setProperty('--skin-2', s.colors[1])
    root.style.setProperty('--skin-3', s.colors[2])
  }
  apply()

  return { skin, appearance, lyricSize }
})
