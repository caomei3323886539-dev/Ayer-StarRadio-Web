import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ASSET_BASES, candidateAssetUrls, normalizeCatalog } from '../src/lib/catalog'
import { CURRENT_SHELL_CACHE, isWithinSwScope, shouldDeleteSwCache } from '../src/lib/swCachePolicy'

describe('catalog normalization & multi-CDN candidates', () => {
  it('normalizes published tracks and skips unpublished or malformed items', () => {
    const tracks = normalizeCatalog(
      {
        tracks: [
          {
            track_id: 't1',
            title: 'Everblue',
            artist: '艾耶尔大陆',
            album: 'OST Vol.1',
            published: true,
            audio: { path: 'music/t1.mp3' },
            cover: { path: './covers/t1.webp' },
          },
          {
            track_id: 't2',
            title: 'Hidden Draft',
            published: false,
            audio: 'music/t2.mp3',
          },
          { track_id: 't3', title: 'Missing Audio' },
        ],
      },
      'https://caomei3323886539-dev.github.io/Ayer-StarRadio/',
    )

    expect(tracks).toHaveLength(1)
    expect(tracks[0].id).toBe('t1')
    expect(tracks[0].audioUrl).toBe('https://caomei3323886539-dev.github.io/Ayer-StarRadio/music/t1.mp3')
    expect(tracks[0].coverUrl).toBe('https://caomei3323886539-dev.github.io/Ayer-StarRadio/covers/t1.webp')
  })

  it('builds fallback CDN mirror URLs while keeping blob URLs untouched', () => {
    const primary = `${ASSET_BASES[0]}music/demo.mp3`
    const candidates = candidateAssetUrls(primary)
    expect(candidates[0]).toBe(primary)
    expect(candidates.length).toBe(ASSET_BASES.length)
    expect(candidates).toContain(`${ASSET_BASES[1]}music/demo.mp3`)

    expect(candidateAssetUrls('blob:http://localhost/abc')).toEqual(['blob:http://localhost/abc'])
  })
})

describe('Service Worker cache cleanup & scope policy', () => {
  it('deletes only outdated web shell caches and strictly preserves offline audio & sibling caches', () => {
    expect(shouldDeleteSwCache('ayer-web-v1')).toBe(true)
    expect(shouldDeleteSwCache('ayer-web-shell-v2')).toBe(true)
    expect(shouldDeleteSwCache('ayer-web-shell-v3')).toBe(true)

    // 当前生效外壳缓存不得删除
    expect(shouldDeleteSwCache(CURRENT_SHELL_CACHE)).toBe(false)
    // 用户下载的离线音频缓存绝对不能误删
    expect(shouldDeleteSwCache('ayer-offline-audio-v1')).toBe(false)
    expect(shouldDeleteSwCache('ayer-offline-audio-v2')).toBe(false)
    // 同源 github.io 下其他仓库或未知前缀缓存不得误删
    expect(shouldDeleteSwCache('ayer-web-user-data')).toBe(false)
    expect(shouldDeleteSwCache('ayer-star-radio-v0999-art-nav-20261127')).toBe(false)
  })

  it('keeps public/sw.js cache version aligned with swCachePolicy.ts', () => {
    const swText = readFileSync(resolve(__dirname, '../public/sw.js'), 'utf-8')
    expect(swText).toContain(`const SHELL_CACHE = '${CURRENT_SHELL_CACHE}'`)
    expect(swText).toContain(`const PROTECTED_AUDIO_CACHE_PREFIX = 'ayer-offline-audio-'`)
  })

  it('restricts app shell interception to the SW registration scope on shared github.io origin', () => {
    const scope = 'https://caomei3323886539-dev.github.io/Ayer-StarRadio-Web/'
    expect(isWithinSwScope('https://caomei3323886539-dev.github.io/Ayer-StarRadio-Web/assets/index.js', scope)).toBe(true)
    expect(isWithinSwScope('https://caomei3323886539-dev.github.io/Ayer-StarRadio/index.html', scope)).toBe(false)
  })
})
