import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Track } from '../lib/catalog'
import { parseLrc, type LyricLine } from '../lib/lyrics'
import { useLibrary } from './library'
import { playableUrl } from '../lib/offline'
import * as fx from '../lib/effects'

export type RepeatMode = 'off' | 'all' | 'one'

export const usePlayer = defineStore('player', () => {
  const lib = useLibrary()
  const audio = new Audio()
  audio.preload = 'auto'
  audio.crossOrigin = 'anonymous'
  const preset = ref<fx.PresetId>((localStorage.getItem('ayer:preset') as fx.PresetId) || 'standard')
  const vinyl = ref(localStorage.getItem('ayer:vinyl') === '1')
  watch(vinyl, (v) => localStorage.setItem('ayer:vinyl', v ? '1' : '0'))
  watch(preset, (v) => { localStorage.setItem('ayer:preset', v); if (v !== 'standard') fx.attach(audio); fx.apply(v) })
  function ensureFx() { if (preset.value !== 'standard' && fx.attach(audio)) fx.apply(preset.value) }

  const queue = ref<Track[]>([])
  const index = ref(-1)
  const playing = ref(false)
  const buffering = ref(false)
  const time = ref(0)
  const duration = ref(0)
  const shuffle = ref(false)
  const repeat = ref<RepeatMode>('off')
  const rate = ref(Number(localStorage.getItem('ayer:rate')) || 1)
  const volume = ref(Number(localStorage.getItem('ayer:vol') ?? 1))
  const expanded = ref(false)
  const sleepAt = ref<number | null>(null)
  const sleepEndOfTrack = ref(false)
  let order: number[] = []

  const current = computed(() => queue.value[index.value] ?? null)
  const lyrics = ref<LyricLine[]>([])
  const upNext = computed(() => {
    if (index.value < 0) return []
    const pos = order.indexOf(index.value)
    return order.slice(pos + 1).map((i) => queue.value[i])
  })

  audio.addEventListener('timeupdate', () => (time.value = audio.currentTime))
  audio.addEventListener('durationchange', () => (duration.value = audio.duration || 0))
  audio.addEventListener('play', () => (playing.value = true))
  audio.addEventListener('pause', () => (playing.value = false))
  audio.addEventListener('waiting', () => (buffering.value = true))
  audio.addEventListener('playing', () => (buffering.value = false))
  audio.addEventListener('ended', () => {
    if (sleepEndOfTrack.value) { sleepEndOfTrack.value = false; return }
    if (repeat.value === 'one') { audio.currentTime = 0; audio.play(); return }
    next(true)
  })

  watch(rate, (r) => { audio.playbackRate = r; localStorage.setItem('ayer:rate', String(r)) }, { immediate: true })
  watch(volume, (v) => { audio.volume = v; localStorage.setItem('ayer:vol', String(v)) }, { immediate: true })

  function buildOrder() {
    const n = queue.value.length
    order = [...Array(n).keys()]
    if (shuffle.value) {
      const rest = order.filter((i) => i !== index.value)
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]]
      }
      order = index.value >= 0 ? [index.value, ...rest] : rest
    }
  }

  async function loadLyrics(t: Track) {
    lyrics.value = parseLrc(t.lyrics)
    if (!lyrics.value.length && t.lyricsUrl) {
      try { lyrics.value = parseLrc(await (await fetch(t.lyricsUrl)).text()) } catch { /* 忽略 */ }
    }
  }

  let seq = 0
  async function start(i: number) {
    index.value = i
    const t = queue.value[i]
    if (!t) return
    const my = ++seq
    ensureFx()
    time.value = 0
    const url = await playableUrl(t)
    if (my !== seq) return
    audio.src = url
    audio.playbackRate = rate.value
    audio.play().catch(() => {})
    lib.addRecent(t.id)
    loadLyrics(t)
    updateSession(t)
  }

  function playList(list: Track[], startAt = 0, opts: { shuffle?: boolean } = {}) {
    if (!list.length) return
    queue.value = [...list]
    if (opts.shuffle !== undefined) shuffle.value = opts.shuffle
    index.value = opts.shuffle ? Math.floor(Math.random() * list.length) : startAt
    buildOrder()
    start(index.value)
  }
  function toggle() {
    if (!current.value) { if (lib.tracks.length) playList(lib.tracks); return }
    if (audio.paused) { ensureFx(); audio.play() } else audio.pause()
  }
  function next(auto = false) {
    if (!queue.value.length) return
    const pos = order.indexOf(index.value)
    if (pos + 1 < order.length) start(order[pos + 1])
    else if (repeat.value === 'all' || !auto) start(order[0])
    else audio.pause()
  }
  function prev() {
    if (audio.currentTime > 3) { audio.currentTime = 0; return }
    const pos = order.indexOf(index.value)
    start(order[Math.max(0, pos - 1)])
  }
  function seek(s: number) { audio.currentTime = s }
  function toggleShuffle() { shuffle.value = !shuffle.value; buildOrder() }
  function cycleRepeat() { repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off' }
  function playNext(t: Track) {
    if (!current.value) return playList([t])
    queue.value.push(t)
    const newIdx = queue.value.length - 1
    order.splice(order.indexOf(index.value) + 1, 0, newIdx)
  }
  function addToQueue(t: Track) {
    if (!current.value) return playList([t])
    queue.value.push(t)
    order.push(queue.value.length - 1)
  }
  function jumpTo(t: Track) {
    const i = queue.value.indexOf(t)
    if (i >= 0) start(i)
  }

  // 睡眠定时：分钟数，或 -1 表示播完当前歌曲
  let sleepTimer: number | undefined
  function setSleep(min: number | null) {
    clearTimeout(sleepTimer)
    sleepAt.value = null
    sleepEndOfTrack.value = false
    if (min === -1) sleepEndOfTrack.value = true
    else if (min) {
      sleepAt.value = Date.now() + min * 60000
      sleepTimer = window.setTimeout(fadeOutPause, min * 60000)
    }
  }
  function fadeOutPause() {
    const v0 = audio.volume
    let k = 0
    const iv = setInterval(() => {
      k++
      audio.volume = Math.max(0, v0 * (1 - k / 20))
      if (k >= 20) { clearInterval(iv); audio.pause(); audio.volume = v0; sleepAt.value = null }
    }, 100)
  }

  function updateSession(t: Track) {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title, artist: t.artist, album: t.album,
      artwork: t.coverUrl ? [{ src: t.coverUrl, sizes: '512x512' }] : [],
    })
  }
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => audio.play())
    ms.setActionHandler('pause', () => audio.pause())
    ms.setActionHandler('previoustrack', prev)
    ms.setActionHandler('nexttrack', () => next())
    ms.setActionHandler('seekto', (d) => d.seekTime != null && seek(d.seekTime))
  }

  return {
    queue, index, current, playing, buffering, time, duration, shuffle, repeat, rate, volume, expanded,
    lyrics, upNext, preset, vinyl, sleepAt, sleepEndOfTrack,
    playList, toggle, next, prev, seek, toggleShuffle, cycleRepeat, playNext, addToQueue, jumpTo, setSleep,
  }
})
