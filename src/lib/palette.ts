/**
 * 封面动态取色模块：从封面图采样像素，提取适配沉浸式暗底的主氛围色、辅助流光色与高亮色。
 */
export interface CoverPalette {
  primary: string
  secondary: string
  accent: string
  glow: string
}

const cache = new Map<string, CoverPalette>()

/** 从 RGBA 像素数组计算和谐的封面氛围色板（纯函数，可直接单元测试） */
export function computePaletteFromPixels(rgba: Uint8ClampedArray): CoverPalette {
  let rSum = 0, gSum = 0, bSum = 0, wSum = 0
  let bestSat = -1
  let accR = 88, accG = 148, accB = 235

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3]
    if (a < 128) continue
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const lum = (max + min) / 510
    const sat = max === min ? 0 : (max - min) / (lum > 0.5 ? 510 - max - min : max + min)

    // 避开极端纯黑/纯白像素，偏好有色彩信息的区域
    const weight = 0.25 + sat * 2.2 * (1 - Math.abs(lum - 0.5) * 1.4)
    if (weight > 0.05) {
      rSum += r * weight
      gSum += g * weight
      bSum += b * weight
      wSum += weight
    }

    // 挑选最具表现力的高饱和点缀色
    if (lum > 0.2 && lum < 0.82 && sat > bestSat) {
      bestSat = sat
      accR = r; accG = g; accB = b
    }
  }

  const baseR = wSum > 0 ? Math.round(rSum / wSum) : 45
  const baseG = wSum > 0 ? Math.round(gSum / wSum) : 68
  const baseB = wSum > 0 ? Math.round(bSum / wSum) : 112

  // 压暗保护：确保亮色封面下白色歌词与控件依然保持高对比度
  const pR = clamp(Math.round(baseR * 0.58), 22, 140)
  const pG = clamp(Math.round(baseG * 0.58), 22, 140)
  const pB = clamp(Math.round(baseB * 0.64), 28, 155)

  const sR = clamp(Math.round(pR * 0.45), 10, 68)
  const sG = clamp(Math.round(pG * 0.45), 10, 68)
  const sB = clamp(Math.round(pB * 0.52), 16, 82)

  // 高亮色适度提亮用于歌词强调与光斑
  const hR = clamp(Math.round(accR * 0.85 + 38), 96, 255)
  const hG = clamp(Math.round(accG * 0.85 + 38), 96, 255)
  const hB = clamp(Math.round(accB * 0.85 + 38), 96, 255)

  return {
    primary: `rgb(${pR}, ${pG}, ${pB})`,
    secondary: `rgb(${sR}, ${sG}, ${sB})`,
    accent: `rgb(${hR}, ${hG}, ${hB})`,
    glow: `rgba(${hR}, ${hG}, ${hB}, 0.42)`,
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

/** 异步加载封面并提取动态色板（支持离线 Cache Storage 与 CORS，结果按 URL 缓存） */
export async function extractCoverPalette(url: string | null): Promise<CoverPalette | null> {
  if (!url || typeof document === 'undefined') return null
  const hit = cache.get(url)
  if (hit) return hit

  let objUrl = ''
  try {
    if (/^(blob:|data:)/.test(url)) {
      objUrl = url
    } else {
      const cached = typeof caches !== 'undefined' ? await caches.match(url) : undefined
      const res = cached && cached.type !== 'opaque' ? cached : await fetch(url, { mode: 'cors' })
      if (!res.ok) return null
      objUrl = URL.createObjectURL(await res.blob())
    }

    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => resolve(null)
      el.src = objUrl
    })
    if (!img) return null

    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, 32, 32)
    const data = ctx.getImageData(0, 0, 32, 32).data
    const pal = computePaletteFromPixels(data)
    if (cache.size > 40) cache.clear()
    cache.set(url, pal)
    return pal
  } catch {
    return null
  } finally {
    if (objUrl && objUrl !== url) URL.revokeObjectURL(objUrl)
  }
}
