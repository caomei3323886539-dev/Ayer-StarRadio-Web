import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { candidateAssetUrls, matchAssetBase, type Track } from '../lib/catalog'
import { reportCdnFailure, reportCdnSuccess } from '../lib/cdnHealth'
import { syncMediaPlaybackState, syncMediaPositionState } from '../lib/backgroundAudio'
import { parseLrc, type LyricLine } from '../lib/lyrics'
import { useLibrary } from './library'
import { playableUrl } from '../lib/offline'
import { extractCoverPalette, type CoverPalette } from '../lib/palette'
import * as fx from '../lib/effects'
import { toast } from '../ui'
import { logger } from '../lib/logger'

export type RepeatMode = 'off' | 'all' | 'one'

export interface QueueEntry {
  track: Track
  queueIndex: number
  orderPos: number
}

/** 稳定播放满该时长（毫秒）后再记入「最近播放」与播放统计，避免播放失败或快速连点切歌污染记录 */
export const RECENT_RECORD_DELAY_MS = 1200
export const PLAYBACK_STATE_KEY = 'ayer-starradio-web:playback-state'

interface PersistedPlayback {
  queueIds: string[]
  order: number[]
  index: number
  shuffle: boolean
  repeat: RepeatMode
  time: number
}

export const usePlayer = defineStore('player', () => {
  const lib = useLibrary()
  const audio = new Audio()
  audio.preload = 'auto'
  audio.crossOrigin = 'anonymous'
  audio.setAttribute?.('playsinline', '')
  audio.setAttribute?.('webkit-playsinline', '')

  const preset = ref<fx.PresetId>((localStorage.getItem('ayer:preset') as fx.PresetId) || 'standard')
  const vinyl = ref(localStorage.getItem('ayer:vinyl') === '1')
  watch(vinyl, (v) => localStorage.setItem('ayer:vinyl', v ? '1' : '0'))
  watch(preset, (v) => {
    localStorage.setItem('ayer:preset', v)
    if (v !== 'standard') fx.attach(audio)
    fx.apply(v)
  })
  function ensureFx() {
    if (preset.value !== 'standard' && fx.attach(audio)) fx.apply(preset.value)
  }

  const queue = ref<Track[]>([])
  const order = ref<number[]>([])
  const index = ref(-1)
  const playing = ref(false)
  const buffering = ref(false)
  const playError = ref<string | null>(null)
  const time = ref(0)
  const duration = ref(0)
  const shuffle = ref(false)
  const repeat = ref<RepeatMode>('off')
  const rate = ref(Number(localStorage.getItem('ayer:rate')) || 1)
  const volume = ref(Number(localStorage.getItem('ayer:vol') ?? 1))
  const expanded = ref(false)
  const sleepAt = ref<number | null>(null)
  const sleepEndOfTrack = ref(false)

  const current = computed(() => queue.value[index.value] ?? null)
  const lyrics = ref<LyricLine[]>([])
  const coverPalette = ref<CoverPalette | null>(null)

  const upNextEntries = computed<QueueEntry[]>(() => {
    if (index.value < 0) return []
    const pos = order.value.indexOf(index.value)
    if (pos < 0) return []
    return order.value
      .slice(pos + 1)
      .map((qi, offset) => ({ track: queue.value[qi], queueIndex: qi, orderPos: pos + 1 + offset }))
      .filter((e) => Boolean(e.track))
  })
  const upNext = computed(() => upNextEntries.value.map((e) => e.track))

  let seq = 0
  let activeCandidates: string[] = []
  let candidateIdx = 0
  let lyricAbort: AbortController | null = null
  let recentTimer: ReturnType<typeof setTimeout> | undefined
  let recentRecordedSeq = -1
  let pendingSeekTime: number | null = null
  let lastSavedAt = 0
  let lastTimeSample = 0
  let restoredLoaded = false

  function persistSession(force = false) {
    const now = Date.now()
    if (!force && now - lastSavedAt < 2000) return
    lastSavedAt = now
    try {
      if (!queue.value.length || index.value < 0) {
        localStorage.removeItem(PLAYBACK_STATE_KEY)
        return
      }
      const payload: PersistedPlayback = {
        queueIds: queue.value.map((t) => t.id),
        order: order.value,
        index: index.value,
        shuffle: shuffle.value,
        repeat: repeat.value,
        time: Math.max(0, Math.floor((pendingSeekTime ?? time.value) * 10) / 10),
      }
      localStorage.setItem(PLAYBACK_STATE_KEY, JSON.stringify(payload))
    } catch { /* 忽略配额异常 */ }
  }

  function clearRecentTimer() {
    if (recentTimer !== undefined) {
      clearTimeout(recentTimer)
      recentTimer = undefined
    }
  }

  function scheduleRecentRecord() {
    clearRecentTimer()
    if (recentRecordedSeq === seq || !current.value) return
    const targetSeq = seq
    const trackId = current.value.id
    recentTimer = setTimeout(() => {
      if (seq === targetSeq && playing.value && current.value?.id === trackId && recentRecordedSeq !== targetSeq) {
        recentRecordedSeq = targetSeq
        lib.addRecent(trackId)
        lib.recordPlay(trackId)
      }
    }, RECENT_RECORD_DELAY_MS)
  }

  function describeMediaError(code?: number): string {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return '当前网络已断开，无法加载在线音频'
    }
    switch (code) {
      case 2:
        return '网络连接异常，音频加载失败'
      case 3:
        return '音频解码失败，文件可能已损坏'
      case 4:
        return '音频资源不可用或浏览器不支持该格式'
      default:
        return '播放失败，请检查网络或稍后重试'
    }
  }

  function failPlayback(t: Track | null, message: string) {
    clearRecentTimer()
    playing.value = false
    buffering.value = false
    playError.value = message
    toast(t ? `「${t.title}」${message}` : message)
  }

  async function safePlay(mySeq: number, t: Track) {
    try {
      const p = audio.play()
      if (p && typeof p.then === 'function') await p
    } catch (err) {
      if (mySeq !== seq) return
      const name = (err as { name?: string })?.name
      // 快速切歌或主动暂停打断正在加载的 play() 请求属于正常现象
      if (name === 'AbortError') return
      if (name === 'NotAllowedError') {
        failPlayback(t, '浏览器限制了自动播放，请再次点击播放')
        return
      }
      if (tryNextCandidate(mySeq, t)) return
      failPlayback(t, describeMediaError(audio.error?.code))
    }
  }

  function tryNextCandidate(mySeq: number, t: Track): boolean {
    if (mySeq !== seq) return false
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
    const failedUrl = activeCandidates[candidateIdx]
    const failedBase = failedUrl ? matchAssetBase(failedUrl) : null
    if (failedBase) reportCdnFailure(failedBase)
    if (candidateIdx + 1 >= activeCandidates.length) return false
    candidateIdx++
    const nextUrl = activeCandidates[candidateIdx]
    toast('音频加载受阻，正在切换备用线路…')
    audio.src = nextUrl
    audio.playbackRate = rate.value
    void safePlay(mySeq, t)
    return true
  }

  audio.addEventListener('loadedmetadata', () => {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
    if (pendingSeekTime != null && pendingSeekTime > 0) {
      const clamped = duration.value > 0 ? Math.min(pendingSeekTime, Math.max(0, duration.value - 1)) : pendingSeekTime
      try { audio.currentTime = clamped } catch { /* 忽略 */ }
      time.value = clamped
      lastTimeSample = clamped
      pendingSeekTime = null
    }
    syncMediaPositionState(duration.value, time.value, rate.value)
  })
  audio.addEventListener('timeupdate', () => {
    const cur = audio.currentTime
    if (playing.value && cur > lastTimeSample) {
      const delta = cur - lastTimeSample
      if (delta > 0 && delta <= 5) lib.recordListenSeconds(delta)
    }
    lastTimeSample = cur
    time.value = cur
    persistSession(false)
  })
  audio.addEventListener('durationchange', () => {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
    syncMediaPositionState(duration.value, time.value, rate.value)
  })
  audio.addEventListener('play', () => {
    playing.value = true
    playError.value = null
    lastTimeSample = audio.currentTime
    syncMediaPlaybackState(true, Boolean(current.value))
  })
  audio.addEventListener('pause', () => {
    playing.value = false
    buffering.value = false
    clearRecentTimer()
    syncMediaPlaybackState(false, Boolean(current.value))
    syncMediaPositionState(duration.value, audio.currentTime, rate.value)
    persistSession(true)
  })
  audio.addEventListener('waiting', () => (buffering.value = true))
  audio.addEventListener('playing', () => {
    playing.value = true
    buffering.value = false
    playError.value = null
    lastTimeSample = audio.currentTime
    const okBase = matchAssetBase(activeCandidates[candidateIdx] || '')
    if (okBase) reportCdnSuccess(okBase)
    syncMediaPlaybackState(true, Boolean(current.value))
    syncMediaPositionState(duration.value, audio.currentTime, rate.value)
    scheduleRecentRecord()
  })
  audio.addEventListener('error', () => {
    const t = current.value
    if (!t || !audio.getAttribute('src')) return
    const code = audio.error?.code
    if (code === 1) return // MEDIA_ERR_ABORTED
    logger.warn('player', `音频加载异常，尝试回退线路: ${t.title}`, { code, src: activeCandidates[candidateIdx] })
    if (tryNextCandidate(seq, t)) return
    const reason = describeMediaError(code)
    logger.error('player', `所有线路播放失败: ${t.title} (${reason})`)
    failPlayback(t, reason)
  })
  audio.addEventListener('ended', () => {
    clearRecentTimer()
    if (recentRecordedSeq !== seq && current.value && !playError.value) {
      recentRecordedSeq = seq
      lib.addRecent(current.value.id)
      lib.recordPlay(current.value.id)
    }
    if (sleepEndOfTrack.value) {
      sleepEndOfTrack.value = false
      return
    }
    if (repeat.value === 'one') {
      audio.currentTime = 0
      void safePlay(seq, current.value!)
      return
    }
    next(true)
  })

  watch(rate, (r) => { audio.playbackRate = r; localStorage.setItem('ayer:rate', String(r)) }, { immediate: true })
  watch(volume, (v) => { audio.volume = v; localStorage.setItem('ayer:vol', String(v)) }, { immediate: true })

  function buildOrder() {
    const n = queue.value.length
    const base = [...Array(n).keys()]
    if (shuffle.value) {
      const rest = base.filter((i) => i !== index.value)
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]]
      }
      order.value = index.value >= 0 && index.value < n ? [index.value, ...rest] : rest
    } else {
      order.value = base
    }
  }

  async function loadLyrics(t: Track, mySeq: number, targetIdx: number) {
    lyricAbort?.abort()
    lyricAbort = null
    const inline = parseLrc(t.lyrics)
    lyrics.value = inline
    if (inline.length || !t.lyricsUrl) return

    const ctl = new AbortController()
    lyricAbort = ctl
    try {
      const res = await fetch(t.lyricsUrl, { signal: ctl.signal })
      if (!res.ok) return
      const text = await res.text()
      if (mySeq !== seq || index.value !== targetIdx) return
      lyrics.value = parseLrc(text)
    } catch {
      // 被快速切歌 abort 或网络异常时保持空歌词，不覆盖新歌状态
    } finally {
      if (lyricAbort === ctl) lyricAbort = null
    }
  }

  async function start(i: number, opts: { resumeTime?: number; autoplay?: boolean } = {}) {
    const t = queue.value[i]
    if (!t) return
    const my = ++seq
    index.value = i
    clearRecentTimer()
    const targetResume = opts.resumeTime && opts.resumeTime > 0 ? opts.resumeTime : 0
    pendingSeekTime = targetResume > 0 ? targetResume : null
    time.value = targetResume
    lastTimeSample = targetResume
    duration.value = 0
    playError.value = null
    buffering.value = opts.autoplay !== false

    // 同步切换歌词与系统媒体卡片，杜绝切歌期间残留上一首歌词
    void loadLyrics(t, my, i)
    updateSession(t)
    void extractCoverPalette(t.coverUrl).then((pal) => {
      if (my === seq) coverPalette.value = pal
    })
    persistSession(true)

    if (typeof navigator !== 'undefined' && navigator.onLine === false && !lib.isOffline(t.id)) {
      try { audio.pause() } catch { /* 忽略 */ }
      audio.removeAttribute('src')
      if (opts.autoplay !== false) failPlayback(t, '当前处于离线状态，该歌曲尚未离线缓存')
      return
    }

    ensureFx()
    let url: string
    try {
      url = await playableUrl(t)
    } catch {
      if (my !== seq) return
      if (opts.autoplay !== false) failPlayback(t, '读取本地音频缓存失败')
      return
    }
    if (my !== seq) return

    activeCandidates = candidateAssetUrls(url)
    candidateIdx = 0
    audio.src = activeCandidates[0] || url
    audio.playbackRate = rate.value
    if (targetResume > 0) {
      try { audio.currentTime = targetResume } catch { /* 待 loadedmetadata 再定位 */ }
    }
    if (opts.autoplay !== false) {
      await safePlay(my, t)
    } else {
      buffering.value = false
    }
  }

  /** 启动时恢复上次播放队列与播放进度（不强行自动播音，用户点击播放后从上次秒数继续） */
  function restoreSession(): boolean {
    if (restoredLoaded || queue.value.length > 0) return false
    restoredLoaded = true
    try {
      const raw = localStorage.getItem(PLAYBACK_STATE_KEY)
      if (!raw) return false
      const data = JSON.parse(raw) as Partial<PersistedPlayback>
      if (!Array.isArray(data.queueIds) || !data.queueIds.length) return false

      const idToNewIdx = new Map<number, number>()
      const restoredQueue: Track[] = []
      data.queueIds.forEach((id, oldIdx) => {
        const found = lib.get(id)
        if (found) {
          idToNewIdx.set(oldIdx, restoredQueue.length)
          restoredQueue.push(found)
        }
      })
      if (!restoredQueue.length) return false

      const mappedIndex = typeof data.index === 'number' ? (idToNewIdx.get(data.index) ?? 0) : 0
      const mappedOrder = Array.isArray(data.order)
        ? data.order.map((oldIdx) => idToNewIdx.get(oldIdx)).filter((v): v is number => v !== undefined)
        : []
      const completeOrder =
        mappedOrder.length === restoredQueue.length ? mappedOrder : [...Array(restoredQueue.length).keys()]

      shuffle.value = Boolean(data.shuffle)
      if (data.repeat === 'off' || data.repeat === 'all' || data.repeat === 'one') repeat.value = data.repeat
      queue.value = restoredQueue
      order.value = completeOrder
      index.value = mappedIndex

      const resumeTime = typeof data.time === 'number' && Number.isFinite(data.time) && data.time > 0 ? data.time : 0
      void start(mappedIndex, { resumeTime, autoplay: false })
      return true
    } catch {
      return false
    }
  }

  function retry() {
    if (index.value >= 0) void start(index.value, { resumeTime: time.value })
  }

  function playList(list: Track[], startAt = 0, opts: { shuffle?: boolean } = {}) {
    if (!list.length) return
    queue.value = [...list]
    if (opts.shuffle !== undefined) shuffle.value = opts.shuffle
    index.value = opts.shuffle ? Math.floor(Math.random() * list.length) : startAt
    buildOrder()
    void start(index.value)
  }

  function toggle() {
    if (!current.value) {
      if (lib.allTracks.length) playList(lib.allTracks)
      return
    }
    if (playError.value) {
      retry()
      return
    }
    if (audio.paused) {
      ensureFx()
      if (!audio.getAttribute('src')) {
        void start(index.value, { resumeTime: time.value, autoplay: true })
      } else {
        if (pendingSeekTime != null && pendingSeekTime > 0) {
          try { audio.currentTime = pendingSeekTime } catch { /* 忽略 */ }
          pendingSeekTime = null
        }
        void safePlay(seq, current.value)
      }
    } else {
      audio.pause()
    }
  }

  function next(auto = false) {
    if (!queue.value.length || !order.value.length) return
    const pos = order.value.indexOf(index.value)
    if (pos + 1 < order.value.length) void start(order.value[pos + 1])
    else if (repeat.value === 'all' || !auto) void start(order.value[0])
    else audio.pause()
  }

  function prev() {
    if (!queue.value.length || !order.value.length) return
    if (audio.currentTime > 3) {
      audio.currentTime = 0
      return
    }
    const pos = order.value.indexOf(index.value)
    void start(order.value[Math.max(0, pos - 1)])
  }

  function seek(s: number) {
    if (!Number.isFinite(s)) return
    const clamped = Math.max(0, s)
    pendingSeekTime = null
    audio.currentTime = clamped
    time.value = clamped
    lastTimeSample = clamped
    persistSession(true)
  }

  function toggleShuffle() {
    shuffle.value = !shuffle.value
    buildOrder()
    persistSession(true)
  }

  function cycleRepeat() {
    repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off'
    persistSession(true)
  }

  function playNext(t: Track) {
    if (!current.value) return playList([t])
    queue.value = [...queue.value, t]
    const newIdx = queue.value.length - 1
    const pos = order.value.indexOf(index.value)
    const nextOrder = [...order.value]
    nextOrder.splice(pos + 1, 0, newIdx)
    order.value = nextOrder
    persistSession(true)
  }

  function addToQueue(t: Track) {
    if (!current.value) return playList([t])
    queue.value = [...queue.value, t]
    order.value = [...order.value, queue.value.length - 1]
    persistSession(true)
  }

  function addManyToQueue(tracks: Track[]) {
    if (!tracks.length) return
    if (!current.value) return playList(tracks)
    const startIdx = queue.value.length
    queue.value = [...queue.value, ...tracks]
    order.value = [...order.value, ...tracks.map((_, i) => startIdx + i)]
    persistSession(true)
  }

  function removeFromQueue(queueIdx: number) {
    if (queueIdx === index.value || queueIdx < 0 || queueIdx >= queue.value.length) return
    queue.value = queue.value.filter((_, idx) => idx !== queueIdx)
    if (queueIdx < index.value) index.value -= 1
    order.value = order.value
      .filter((i) => i !== queueIdx)
      .map((i) => (i > queueIdx ? i - 1 : i))
    persistSession(true)
  }

  function jumpToQueueIndex(queueIdx: number) {
    if (queueIdx >= 0 && queueIdx < queue.value.length) void start(queueIdx)
  }

  function jumpTo(t: Track) {
    const entry = upNextEntries.value.find((e) => e.track.id === t.id)
    if (entry) return jumpToQueueIndex(entry.queueIndex)
    const i = queue.value.indexOf(t)
    if (i >= 0) void start(i)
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
      if (k >= 20) {
        clearInterval(iv)
        audio.pause()
        audio.volume = v0
        sleepAt.value = null
      }
    }, 100)
  }

  function updateSession(t: Track) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album,
      artwork: t.coverUrl ? [{ src: t.coverUrl, sizes: '512x512' }] : [],
    })
  }
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => { if (current.value) { ensureFx(); void safePlay(seq, current.value) } })
    ms.setActionHandler('pause', () => audio.pause())
    ms.setActionHandler('previoustrack', prev)
    ms.setActionHandler('nexttrack', () => next())
    ms.setActionHandler('seekto', (d) => d.seekTime != null && seek(d.seekTime))
  }

  return {
    audio,
    queue, order, index, current, playing, buffering, playError, time, duration, shuffle, repeat, rate, volume, expanded,
    lyrics, coverPalette, upNext, upNextEntries, preset, vinyl, sleepAt, sleepEndOfTrack,
    playList, toggle, retry, next, prev, seek, toggleShuffle, cycleRepeat,
    playNext, addToQueue, addManyToQueue, removeFromQueue, jumpToQueueIndex, jumpTo, setSleep,
    restoreSession, persistSession,
  }
})
