/**
 * 多线路 CDN 健康状态与自动故障恢复：
 * - 记录每个节点的失败次数、冷却截止时间（指数退避，最高 5 分钟）与最近成功延迟；
 * - 自动优先选择健康且延迟更低的节点，跳过冷却中的故障节点；冷却到期后自动重新纳入探测。
 */
export interface CdnNodeHealth {
  base: string
  label: string
  failures: number
  cooldownUntil: number
  lastLatencyMs: number | null
  lastOkAt: number | null
}

const NODE_LABELS: Record<string, string> = {
  'caomei3323886539-dev.github.io': 'GitHub Pages 主源',
  'raw.githubusercontent.com': 'GitHub Raw 实时源',
  'gh-proxy.com': 'gh-proxy 国内镜像',
  'fastly.jsdelivr.net': 'jsDelivr Fastly 节点',
  'gcore.jsdelivr.net': 'jsDelivr Gcore 节点',
  'cdn.jsdelivr.net': 'jsDelivr 全球节点',
}

function labelFor(base: string): string {
  try {
    const host = new URL(base).host
    return NODE_LABELS[host] || host
  } catch {
    return base
  }
}

const nodes = new Map<string, CdnNodeHealth>()

function ensureNode(base: string): CdnNodeHealth {
  let n = nodes.get(base)
  if (!n) {
    n = { base, label: labelFor(base), failures: 0, cooldownUntil: 0, lastLatencyMs: null, lastOkAt: null }
    nodes.set(base, n)
  }
  return n
}

export function reportCdnSuccess(base: string, latencyMs?: number, now = Date.now()) {
  const n = ensureNode(base)
  n.failures = 0
  n.cooldownUntil = 0
  n.lastOkAt = now
  if (typeof latencyMs === 'number' && Number.isFinite(latencyMs)) {
    n.lastLatencyMs = Math.max(1, Math.round(latencyMs))
  }
}

export function reportCdnFailure(base: string, now = Date.now()) {
  const n = ensureNode(base)
  n.failures += 1
  // 指数退避冷却：30s -> 60s -> 120s -> 最高 300s
  const backoffMs = Math.min(300_000, 30_000 * Math.pow(2, n.failures - 1))
  n.cooldownUntil = now + backoffMs
}

/** 按健康状态与延迟对候选线路排序：健康节点优先，冷却中节点置后兜底（绝不彻底丢弃） */
export function rankCdnBases(bases: string[], now = Date.now()): string[] {
  const healthy: string[] = []
  const cooling: string[] = []
  for (const b of bases) {
    const n = ensureNode(b)
    if (n.cooldownUntil > now) cooling.push(b)
    else healthy.push(b)
  }
  healthy.sort((a, b) => {
    const la = ensureNode(a).lastLatencyMs
    const lb = ensureNode(b).lastLatencyMs
    if (la != null && lb != null) return la - lb
    if (la != null) return -1
    if (lb != null) return 1
    return 0
  })
  cooling.sort((a, b) => ensureNode(a).cooldownUntil - ensureNode(b).cooldownUntil)
  return [...healthy, ...cooling]
}

export function getCdnHealthSnapshot(bases: string[], now = Date.now()): (CdnNodeHealth & { healthy: boolean })[] {
  return bases.map((b) => {
    const n = ensureNode(b)
    return { ...n, healthy: n.cooldownUntil <= now }
  })
}

export function resetCdnHealth() {
  nodes.clear()
}
