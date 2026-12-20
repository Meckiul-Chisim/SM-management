import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStaleChunkRecovery, isChunkLoadError } from './staleChunks.js'

function fakeWindow({ storageWorks = true } = {}) {
  const listeners = {}
  const store = {}
  return {
    addEventListener: (name, fn) => { listeners[name] = fn },
    removeEventListener: (name) => { delete listeners[name] },
    location: { reload: vi.fn() },
    sessionStorage: storageWorks
      ? { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v } }
      : { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } },
    fire: () => { const event = { preventDefault: vi.fn() }; listeners['vite:preloadError'](event); return event },
  }
}

describe('stale page file recovery', () => {
  afterEach(() => vi.useRealTimers())

  it('recognises page-file load errors', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/x.js'))).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
  })

  it('reloads once, then lets the error screen show instead of looping', () => {
    vi.useFakeTimers()
    const win = fakeWindow()
    installStaleChunkRecovery(win)
    const first = win.fire()
    expect(first.preventDefault).toHaveBeenCalled()
    expect(win.location.reload).toHaveBeenCalledTimes(1)
    const second = win.fire()
    expect(second.preventDefault).not.toHaveBeenCalled()
    expect(win.location.reload).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(31000)
    win.fire()
    expect(win.location.reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload when storage is blocked, because a loop could not be stopped', () => {
    const win = fakeWindow({ storageWorks: false })
    installStaleChunkRecovery(win)
    win.fire()
    expect(win.location.reload).not.toHaveBeenCalled()
  })
})
