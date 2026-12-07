'use client'

// Qads liquid look — light on the glass. A pane under the mouse gets a soft highlight that follows
// the pointer (qads-liquid.css reads --lq-x / --lq-y and [data-lit]); style cards also lean a little
// towards it (--lq-tx / --lq-ty, −1 … 1). One listener for the whole page, one write per frame,
// mouse only; nothing happens with animations off or reduced motion.

import { useEffect } from 'react'

const PANES = '.qz-box, .qx-card, .qr-card'
const REDUCE = '(prefers-reduced-motion: reduce)'

export function QadsGlassLight() {
  useEffect(() => {
    let lit: HTMLElement | null = null
    let raf = 0
    let last: PointerEvent | null = null
    const clear = () => {
      if (!lit) return
      lit.removeAttribute('data-lit')
      lit.style.removeProperty('--lq-tx')
      lit.style.removeProperty('--lq-ty')
      lit = null
    }
    const apply = () => {
      raf = 0
      const e = last
      if (!e) return
      const still = document.documentElement.dataset.motion === 'off' || window.matchMedia(REDUCE).matches
      const pane = still || !(e.target instanceof Element) ? null : e.target.closest<HTMLElement>(PANES)
      if (pane !== lit) clear()
      if (!pane) return
      const r = pane.getBoundingClientRect()
      if (!r.width || !r.height) return
      lit = pane
      pane.setAttribute('data-lit', '')
      pane.style.setProperty('--lq-x', `${Math.round(e.clientX - r.left)}px`)
      pane.style.setProperty('--lq-y', `${Math.round(e.clientY - r.top)}px`)
      pane.style.setProperty('--lq-tx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3))
      pane.style.setProperty('--lq-ty', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3))
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      last = e
      if (!raf) raf = requestAnimationFrame(apply)
    }
    const leave = () => { last = null; clear() }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      if (raf) cancelAnimationFrame(raf)
      clear()
    }
  }, [])
  return null
}
