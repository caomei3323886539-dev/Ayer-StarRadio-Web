import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handleGlobalKeydown, isEditableTarget, type ShortcutHandlers } from '../src/lib/shortcuts'
import { closeMenus, openContextMenu, openSheet, setRightPanel, toggleRightPanel, ui } from '../src/ui'

function makeHandlers(): ShortcutHandlers {
  return {
    togglePlay: vi.fn(),
    seekBy: vi.fn(),
    prev: vi.fn(),
    next: vi.fn(),
    volumeBy: vi.fn(),
    toggleMute: vi.fn(),
    toggleLyrics: vi.fn(),
    toggleQueue: vi.fn(),
    toggleShuffle: vi.fn(),
    cycleRepeat: vi.fn(),
    toggleFavorite: vi.fn(),
    focusSearch: vi.fn(),
    toggleHelp: vi.fn(),
    escape: vi.fn(),
  }
}

function keyEvent(init: KeyboardEventInit, target: EventTarget = document.body) {
  const e = new KeyboardEvent('keydown', { cancelable: true, ...init })
  Object.defineProperty(e, 'target', { value: target })
  return e
}

describe('global keyboard shortcuts', () => {
  it('triggers playback, seek, volume, panel, search, and help shortcuts cleanly', () => {
    const h = makeHandlers()

    expect(handleGlobalKeydown(keyEvent({ key: ' ', code: 'Space' }), h)).toBe(true)
    expect(h.togglePlay).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'k' }), h)).toBe(true)
    expect(h.togglePlay).toHaveBeenCalledTimes(2)

    expect(handleGlobalKeydown(keyEvent({ key: 'ArrowRight' }), h)).toBe(true)
    expect(h.seekBy).toHaveBeenCalledWith(5)

    expect(handleGlobalKeydown(keyEvent({ key: 'ArrowLeft', shiftKey: true }), h)).toBe(true)
    expect(h.prev).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'ArrowUp' }), h)).toBe(true)
    expect(h.volumeBy).toHaveBeenCalledWith(0.05)

    expect(handleGlobalKeydown(keyEvent({ key: 'm' }), h)).toBe(true)
    expect(h.toggleMute).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'l' }), h)).toBe(true)
    expect(h.toggleLyrics).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'q' }), h)).toBe(true)
    expect(h.toggleQueue).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 's' }), h)).toBe(true)
    expect(h.toggleShuffle).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'r' }), h)).toBe(true)
    expect(h.cycleRepeat).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'f' }), h)).toBe(true)
    expect(h.toggleFavorite).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: '/' }), h)).toBe(true)
    expect(h.focusSearch).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: '?' }), h)).toBe(true)
    expect(h.toggleHelp).toHaveBeenCalledTimes(1)
  })

  it('ignores single-key shortcuts when typing inside inputs, except Escape and Cmd/Ctrl+K', () => {
    const h = makeHandlers()
    const input = document.createElement('input')
    expect(isEditableTarget(input)).toBe(true)

    expect(handleGlobalKeydown(keyEvent({ key: ' ', code: 'Space' }, input), h)).toBe(false)
    expect(handleGlobalKeydown(keyEvent({ key: 'l' }, input), h)).toBe(false)
    expect(h.togglePlay).not.toHaveBeenCalled()
    expect(h.toggleLyrics).not.toHaveBeenCalled()

    expect(handleGlobalKeydown(keyEvent({ key: 'k', ctrlKey: true }, input), h)).toBe(true)
    expect(h.focusSearch).toHaveBeenCalledTimes(1)

    expect(handleGlobalKeydown(keyEvent({ key: 'Escape' }, input), h)).toBe(true)
    expect(h.escape).toHaveBeenCalledTimes(1)
  })
})

describe('desktop UI state (RightPanel & ContextMenu)', () => {
  beforeEach(() => {
    localStorage.clear()
    closeMenus()
    setRightPanel(null)
  })

  it('toggles and persists right panel tabs', () => {
    toggleRightPanel('lyrics')
    expect(ui.rightPanel).toBe('lyrics')
    expect(localStorage.getItem('ayer:rightPanel')).toBe('lyrics')

    toggleRightPanel('queue')
    expect(ui.rightPanel).toBe('queue')

    toggleRightPanel('queue')
    expect(ui.rightPanel).toBeNull()
    expect(localStorage.getItem('ayer:rightPanel')).toBeNull()
  })

  it('keeps ContextMenu and ActionSheet mutually exclusive', () => {
    openSheet({ title: 'Sheet', actions: [] })
    expect(ui.sheet?.title).toBe('Sheet')

    openContextMenu(120, 240, { title: 'Menu', actions: [] })
    expect(ui.sheet).toBeNull()
    expect(ui.contextMenu).toMatchObject({ x: 120, y: 240, title: 'Menu' })

    closeMenus()
    expect(ui.contextMenu).toBeNull()
  })
})
