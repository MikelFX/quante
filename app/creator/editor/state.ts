'use client'

// Content Creator editor — one design with undo and redo. A change with the same `key` as the one
// before it (a slider being pulled, letters being typed) is one step back, not fifty; a key that
// starts with "!" is one gesture, however long it takes.
import { useCallback, useRef, useState } from 'react'
import type { DesignKit } from '@/lib/creator/kit'

interface History { past: DesignKit[]; now: DesignKit; next: DesignKit[] }
export type Change = (to: DesignKit | ((now: DesignKit) => DesignKit), key?: string) => void

export function useHistory(first: DesignKit) {
  const [h, set] = useState<History>({ past: [], now: first, next: [] })
  const last = useRef({ key: '', at: 0 })
  const change = useCallback<Change>((to, key = '') => {
    const at = performance.now()
    const same = key !== '' && key === last.current.key && (key[0] === '!' || at - last.current.at < 1200)
    last.current = { key, at }
    set((x) => {
      const now = typeof to === 'function' ? to(x.now) : to
      return now === x.now ? x : { past: same && x.past.length ? x.past : [...x.past.slice(-79), x.now], now, next: [] }
    })
  }, [])
  const undo = useCallback(() => { last.current.key = ''; set((x) => (x.past.length ? { past: x.past.slice(0, -1), now: x.past[x.past.length - 1], next: [x.now, ...x.next] } : x)) }, [])
  const redo = useCallback(() => { last.current.key = ''; set((x) => (x.next.length ? { past: [...x.past, x.now], now: x.next[0], next: x.next.slice(1) } : x)) }, [])
  const reset = useCallback((k: DesignKit) => { last.current.key = ''; set({ past: [], now: k, next: [] }) }, [])
  return { kit: h.now, change, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.next.length > 0 }
}
