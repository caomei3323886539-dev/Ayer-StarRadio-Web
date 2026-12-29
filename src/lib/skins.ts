/**
 * 角色皮肤配置系统：统一定义每个艾耶尔角色主题的深/浅色板、氛围流光与横幅文案。
 * 新增角色皮肤只需在此注册新的 CharacterSkinConfig 条目即可全站生效。
 */
export interface SkinPalette {
  accent: string
  accentSoft: string
  glow1: string
  glow2: string
  glow3: string
  bannerGradient: string
  bannerText: string
  bannerSub: string
  themeColor: string
}

export interface CharacterSkinConfig {
  id: string
  name: string
  subtitle: string
  badge: string
  tagline: string
  pattern: 'stars' | 'petals' | 'none'
  colors: [string, string, string]
  accent: string
  light: SkinPalette
  dark: SkinPalette
  available: boolean
}

export const SKINS: CharacterSkinConfig[] = [
  {
    id: 'star_radio_default',
    name: '星音常态',
    subtitle: '冰蓝 · 银白 · 浅金 液态玻璃',
    badge: '星界启航 · 液态玻璃',
    tagline: '在星辉流转的频率里，聆听来自艾耶尔大陆的每一段旋律。',
    pattern: 'stars',
    colors: ['#EAF4FF', '#BFE0FF', '#7FB8F0'],
    accent: '#2F7FE0',
    light: {
      accent: '#1D68C4',
      accentSoft: 'rgba(29, 104, 196, 0.14)',
      glow1: '#86C3FF',
      glow2: '#C7E2FF',
      glow3: '#FFE7BA',
      bannerGradient: 'linear-gradient(135deg, #1b4f9c 0%, #2f7fe0 48%, #6cb4f7 100%)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(255, 255, 255, 0.86)',
      themeColor: '#f5f8fd',
    },
    dark: {
      accent: '#5AA9FF',
      accentSoft: 'rgba(90, 169, 255, 0.2)',
      glow1: '#1E4E8C',
      glow2: '#2B6CB0',
      glow3: '#4A5568',
      bannerGradient: 'linear-gradient(135deg, #0d2142 0%, #1c4a8a 52%, #3170c2 100%)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(235, 244, 255, 0.84)',
      themeColor: '#05080f',
    },
    available: true,
  },
  {
    id: 'sletia',
    name: '斯蕾缇娅',
    subtitle: '紫金夜幕 · 深红蔷薇点缀',
    badge: '紫金夜幕 · 蔷薇咏叹',
    tagline: '夜色垂落星穹之时，蔷薇与弦音在静谧长夜中悄然绽放。',
    pattern: 'petals',
    colors: ['#B0A8F1', '#8A72D0', '#4C327F'],
    accent: '#D92B4B',
    light: {
      accent: '#D92B4B',
      accentSoft: 'rgba(217, 43, 75, 0.14)',
      glow1: '#A797EE',
      glow2: '#876BCE',
      glow3: '#F29BB2',
      bannerGradient: 'linear-gradient(135deg, #3a2368 0%, #6d4cb0 48%, #c93356 100%)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(255, 240, 246, 0.88)',
      themeColor: '#f8f5fc',
    },
    dark: {
      accent: '#F24B6A',
      accentSoft: 'rgba(242, 75, 106, 0.22)',
      glow1: '#4C327F',
      glow2: '#7A54B8',
      glow3: '#8C1D3A',
      bannerGradient: 'linear-gradient(135deg, #1f113c 0%, #4b2d80 50%, #9b2242 100%)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(248, 232, 245, 0.86)',
      themeColor: '#0a0712',
    },
    available: true,
  },
  {
    id: 'coming_soon',
    name: '更多艾耶尔角色主题 · 敬请期待',
    subtitle: '预留扩展槽位',
    badge: '扩展槽位',
    tagline: '更多角色专属主题与视觉舞台正在筹备中。',
    pattern: 'none',
    colors: ['#d9e2ec', '#bcccdc', '#9fb3c8'],
    accent: '#627D98',
    light: {
      accent: '#627D98',
      accentSoft: 'rgba(98, 125, 152, 0.14)',
      glow1: '#bcccdc',
      glow2: '#d9e2ec',
      glow3: '#f0f4f8',
      bannerGradient: 'linear-gradient(135deg, #486581, #829ab1)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(255,255,255,.85)',
      themeColor: '#f5f7fa',
    },
    dark: {
      accent: '#9fb3c8',
      accentSoft: 'rgba(159, 179, 200, 0.2)',
      glow1: '#334e68',
      glow2: '#486581',
      glow3: '#243b53',
      bannerGradient: 'linear-gradient(135deg, #243b53, #486581)',
      bannerText: '#ffffff',
      bannerSub: 'rgba(255,255,255,.85)',
      themeColor: '#0b0e14',
    },
    available: false,
  },
]

export const AVAILABLE_SKINS = SKINS.filter((s) => s.available)

export function getSkinConfig(id: string): CharacterSkinConfig {
  return SKINS.find((s) => s.id === id && s.available) ?? SKINS[0]
}

export function nextAvailableSkin(currentId: string): CharacterSkinConfig {
  const idx = AVAILABLE_SKINS.findIndex((s) => s.id === currentId)
  return AVAILABLE_SKINS[(idx + 1) % AVAILABLE_SKINS.length] ?? SKINS[0]
}
