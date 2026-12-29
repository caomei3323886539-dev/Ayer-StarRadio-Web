import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { AVAILABLE_SKINS, getSkinConfig, nextAvailableSkin, SKINS, type CharacterSkinConfig } from '../lib/skins'
import type { LyricDisplayMode } from '../lib/lyrics'

export { SKINS, AVAILABLE_SKINS, type CharacterSkinConfig }
export type Appearance = 'auto' | 'light' | 'dark'

const OFFSET_KEY = 'ayer:lyricOffsets'
function loadOffsets(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFSET_KEY) || '{}')
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

export const useSettings = defineStore('settings', () => {
  const skin = ref(localStorage.getItem('ayer:skin') || 'star_radio_default')
  const appearance = ref<Appearance>((localStorage.getItem('ayer:appearance') as Appearance) || 'auto')
  const lyricSize = ref<'s' | 'm' | 'l'>((localStorage.getItem('ayer:lyricSize') as 's' | 'm' | 'l') || 'm')
  const lyricMode = ref<LyricDisplayMode>((localStorage.getItem('ayer:lyricMode') as LyricDisplayMode) || 'bilingual')
  const dynamicTheme = ref(localStorage.getItem('ayer:dynamicTheme') !== '0')
  const lyricOffsets = ref<Record<string, number>>(loadOffsets())

  const systemDark = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  )

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener?.('change', (e) => {
      systemDark.value = e.matches
      apply()
    })
  }

  const isDark = computed(() => appearance.value === 'dark' || (appearance.value === 'auto' && systemDark.value))
  const currentSkin = computed(() => getSkinConfig(skin.value))
  const currentPalette = computed(() => (isDark.value ? currentSkin.value.dark : currentSkin.value.light))

  function getLyricOffset(trackId?: string | null): number {
    if (!trackId) return 0
    return lyricOffsets.value[trackId] ?? 0
  }

  function adjustLyricOffset(trackId: string, deltaSec: number) {
    const cur = getLyricOffset(trackId)
    const next = Math.max(-15, Math.min(15, Math.round((cur + deltaSec) * 10) / 10))
    if (next === 0) {
      const copy = { ...lyricOffsets.value }
      delete copy[trackId]
      lyricOffsets.value = copy
    } else {
      lyricOffsets.value = { ...lyricOffsets.value, [trackId]: next }
    }
  }

  function resetLyricOffset(trackId: string) {
    if (!(trackId in lyricOffsets.value)) return
    const copy = { ...lyricOffsets.value }
    delete copy[trackId]
    lyricOffsets.value = copy
  }

  function cycleSkin() {
    skin.value = nextAvailableSkin(skin.value).id
    return currentSkin.value
  }

  function cycleLyricMode(): LyricDisplayMode {
    const order: LyricDisplayMode[] = ['bilingual', 'original', 'translation']
    lyricMode.value = order[(order.indexOf(lyricMode.value) + 1) % order.length]
    return lyricMode.value
  }

  function apply() {
    if (typeof document === 'undefined') return
    const s = currentSkin.value
    const p = currentPalette.value
    const root = document.documentElement
    root.dataset.skin = s.id
    root.dataset.appearance = appearance.value
    root.dataset.theme = isDark.value ? 'dark' : 'light'
    root.style.setProperty('--accent', p.accent)
    root.style.setProperty('--accent-soft', p.accentSoft)
    root.style.setProperty('--skin-1', p.glow1)
    root.style.setProperty('--skin-2', p.glow2)
    root.style.setProperty('--skin-3', p.glow3)
    root.style.setProperty('--banner-bg', p.bannerGradient)
    root.style.setProperty('--banner-text', p.bannerText)
    root.style.setProperty('--banner-sub', p.bannerSub)

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = p.themeColor
  }

  watch([skin, appearance, lyricSize, lyricMode, dynamicTheme, isDark], () => {
    localStorage.setItem('ayer:skin', skin.value)
    localStorage.setItem('ayer:appearance', appearance.value)
    localStorage.setItem('ayer:lyricSize', lyricSize.value)
    localStorage.setItem('ayer:lyricMode', lyricMode.value)
    localStorage.setItem('ayer:dynamicTheme', dynamicTheme.value ? '1' : '0')
    apply()
  })

  watch(lyricOffsets, (val) => {
    localStorage.setItem(OFFSET_KEY, JSON.stringify(val))
  }, { deep: true })

  apply()

  return {
    skin,
    appearance,
    lyricSize,
    lyricMode,
    dynamicTheme,
    lyricOffsets,
    isDark,
    currentSkin,
    currentPalette,
    getLyricOffset,
    adjustLyricOffset,
    resetLyricOffset,
    cycleSkin,
    cycleLyricMode,
  }
})
