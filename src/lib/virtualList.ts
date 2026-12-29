export interface VirtualWindowInput {
  total: number
  itemHeight: number
  scrollTop: number
  viewportHeight: number
  overscan?: number
}

export interface VirtualWindow {
  start: number
  end: number
  offsetY: number
  totalHeight: number
}

/** 计算长列表虚拟滚动窗口范围（纯函数，可直接单元测试） */
export function computeVirtualWindow(input: VirtualWindowInput): VirtualWindow {
  const { total, itemHeight, scrollTop, viewportHeight } = input
  const overscan = input.overscan ?? 6
  if (total <= 0 || itemHeight <= 0) {
    return { start: 0, end: 0, offsetY: 0, totalHeight: 0 }
  }
  const safeScroll = Math.max(0, scrollTop)
  const visibleCount = Math.max(1, Math.ceil(viewportHeight / itemHeight))
  const rawStart = Math.floor(safeScroll / itemHeight)
  const start = Math.max(0, rawStart - overscan)
  const end = Math.min(total, rawStart + visibleCount + overscan)
  return {
    start,
    end,
    offsetY: start * itemHeight,
    totalHeight: total * itemHeight,
  }
}
