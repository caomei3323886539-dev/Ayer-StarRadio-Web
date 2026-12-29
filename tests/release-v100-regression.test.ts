import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildDiagnosticReport,
  clearLogs,
  dismissFatalError,
  lastFatalError,
  logEntries,
  logger,
} from '../src/lib/logger'
import { detectBrowserLabel, safeUuid } from '../src/lib/compat'
import { CURRENT_SHELL_CACHE, shouldDeleteSwCache } from '../src/lib/swCachePolicy'

describe('v1.0.0 structured error logging & diagnostics', () => {
  beforeEach(() => {
    clearLogs()
  })

  it('records info/warn/error logs, builds diagnostic JSON report, and clears cleanly', () => {
    logger.info('app', 'boot ok')
    logger.warn('cdn', 'fallback triggered', { host: 'github.io' })
    logger.error('player', 'decode failed', new Error('MEDIA_ERR_DECODE'))

    expect(logEntries.value).toHaveLength(3)
    expect(logEntries.value[0].level).toBe('error')
    expect(logEntries.value[0].detail).toContain('MEDIA_ERR_DECODE')

    const parsed = JSON.parse(buildDiagnosticReport({ testRun: true }))
    expect(parsed.app).toBe('Ayer-StarRadio-Web')
    expect(parsed.version).toBe('1.0.0')
    expect(parsed.testRun).toBe(true)
    expect(parsed.summary).toEqual({ totalLogs: 3, errors: 1, warnings: 1 })
    expect(parsed.logs).toHaveLength(3)

    lastFatalError.value = 'test error'
    dismissFatalError()
    expect(lastFatalError.value).toBeNull()

    clearLogs()
    expect(logEntries.value).toHaveLength(0)
  })
})

describe('v1.0.0 cross-browser compatibility helpers', () => {
  it('generates unique UUIDs via safeUuid', () => {
    const a = safeUuid()
    const b = safeUuid()
    expect(a.length).toBeGreaterThan(10)
    expect(a).not.toBe(b)
  })

  it('detects Chrome, Edge, Firefox, Safari, iOS and Android browsers accurately', () => {
    expect(detectBrowserLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36')).toBe('Google Chrome (Windows)')
    expect(detectBrowserLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0')).toBe('Microsoft Edge (Windows)')
    expect(detectBrowserLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Mozilla Firefox (macOS)')
    expect(detectBrowserLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Apple Safari (iOS)')
    expect(detectBrowserLabel('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36')).toBe('Google Chrome (Android)')
  })
})

describe('v1.0.0 release invariants (HTML SEO/PWA, SW v6 & package version)', () => {
  it('includes Lighthouse SEO, PWA and Safari metadata in index.html', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf-8')
    expect(html).toContain('lang="zh-CN"')
    expect(html).toContain('name="description"')
    expect(html).toContain('name="mobile-web-app-capable"')
    expect(html).toContain('rel="apple-touch-icon"')
    expect(html).toContain('rel="manifest"')
    expect(html).toContain('<noscript>')
  })

  it('upgrades SW shell cache to v6 while deleting v5 and protecting audio & cover caches', () => {
    expect(CURRENT_SHELL_CACHE).toBe('ayer-web-shell-v6')
    expect(shouldDeleteSwCache('ayer-web-shell-v5')).toBe(true)
    expect(shouldDeleteSwCache('ayer-offline-audio-v1')).toBe(false)
    expect(shouldDeleteSwCache('ayer-cover-cache-v1')).toBe(false)

    const pkg = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf-8'))
    expect(pkg.version).toBe('1.0.0')
  })
})
