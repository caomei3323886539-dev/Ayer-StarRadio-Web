import { ref } from 'vue'

export type LogLevel = 'info' | 'warn' | 'error'

export interface LogEntry {
  id: number
  ts: number
  level: LogLevel
  scope: string
  message: string
  detail?: string
}

const MAX_LOGS = 200
let seq = 1

export const logEntries = ref<LogEntry[]>([])
export const lastFatalError = ref<string | null>(null)

function serializeDetail(detail: unknown): string | undefined {
  if (detail == null) return undefined
  if (detail instanceof Error) {
    return `${detail.name}: ${detail.message}${detail.stack ? '\n' + detail.stack.slice(0, 600) : ''}`
  }
  if (typeof detail === 'string') return detail.slice(0, 600)
  try {
    return JSON.stringify(detail).slice(0, 600)
  } catch {
    return String(detail).slice(0, 600)
  }
}

export function logEvent(level: LogLevel, scope: string, message: string, detail?: unknown): LogEntry {
  const entry: LogEntry = {
    id: seq++,
    ts: Date.now(),
    level,
    scope,
    message,
    detail: serializeDetail(detail),
  }
  const next = [entry, ...logEntries.value]
  if (next.length > MAX_LOGS) next.length = MAX_LOGS
  logEntries.value = next

  if (level === 'error') {
    console.error(`[StarRadio:${scope}] ${message}`, detail ?? '')
  } else if (level === 'warn') {
    console.warn(`[StarRadio:${scope}] ${message}`, detail ?? '')
  }
  return entry
}

export const logger = {
  info: (scope: string, message: string, detail?: unknown) => logEvent('info', scope, message, detail),
  warn: (scope: string, message: string, detail?: unknown) => logEvent('warn', scope, message, detail),
  error: (scope: string, message: string, detail?: unknown) => logEvent('error', scope, message, detail),
}

export function clearLogs() {
  logEntries.value = []
  lastFatalError.value = null
}

export function dismissFatalError() {
  lastFatalError.value = null
}

/** 导出结构化诊断报告（仅包含客户端运行状态与日志，不含任何隐私凭证） */
export function buildDiagnosticReport(extra: Record<string, unknown> = {}): string {
  const nav = typeof navigator !== 'undefined' ? navigator : null
  const report = {
    app: 'Ayer-StarRadio-Web',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    environment: {
      userAgent: nav?.userAgent ?? 'unknown',
      language: nav?.language ?? 'unknown',
      online: nav?.onLine ?? true,
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
      standalone:
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(display-mode: standalone)').matches ||
          Boolean((nav as { standalone?: boolean } | null)?.standalone)),
    },
    ...extra,
    summary: {
      totalLogs: logEntries.value.length,
      errors: logEntries.value.filter((l) => l.level === 'error').length,
      warnings: logEntries.value.filter((l) => l.level === 'warn').length,
    },
    logs: logEntries.value.slice(0, 100),
  }
  return JSON.stringify(report, null, 2)
}

let globalHandlersInstalled = false

export function installGlobalErrorHandlers() {
  if (globalHandlersInstalled || typeof window === 'undefined') return
  globalHandlersInstalled = true

  window.addEventListener('error', (event) => {
    const msg = event.message || '未知脚本错误'
    logEvent('error', 'window', msg, event.error || `${event.filename}:${event.lineno}:${event.colno}`)
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const msg = reason instanceof Error ? reason.message : String(reason || '未处理的异步异常')
    logEvent('error', 'promise', msg, reason)
  })
}
