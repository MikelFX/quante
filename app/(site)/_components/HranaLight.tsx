'use client'

import { useEffect } from 'react'

/**
 * „Hrana“ pointer light (CLAUDE.md §13zl): on a fine pointer, the framed surface under it gets
 * --mx / --my, which hrana.css turns into a soft light on the surface and its lit edges.
 * Nothing moves, nothing on touch; one rAF per frame at most.
 */
const LIT = '.glass, .hero > .w.hin, .mod-top .sh2, .q-hp'

export function HranaLight() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let raf = 0
    let last: PointerEvent | null = null
    const apply = () => {
      raf = 0
      const e = last
      const tg = e && e.target instanceof Element ? e.target.closest<HTMLElement>(LIT) : null
      if (!e || !tg) return
      const r = tg.getBoundingClientRect()
      tg.style.setProperty('--mx', e.clientX - r.left + 'px')
      tg.style.setProperty('--my', e.clientY - r.top + 'px')
    }
    const onMove = (e: PointerEvent) => {
      last = e
      if (!raf) raf = requestAnimationFrame(apply)
    }
    document.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      document.removeEventListener('pointermove', onMove)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])
  return null
}
