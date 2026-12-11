'use client'

import { useEffect, useRef } from 'react'

/**
 * Keeps the lit copy of the product-name band on the base track's clock. Both tracks run the same
 * CSS animation, but Safari on phones pauses and resumes them separately (off screen, see
 * OffscreenPause) and they drift apart, so every name showed twice, offset. While the band is near
 * the screen this copies the base animation's time onto the lit one a few times a second (and right
 * after a pause ends); nothing runs when the band is far away or the animations are off.
 */
export function BandSync() {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const band = ref.current?.parentElement
    if (!band || typeof IntersectionObserver !== 'function') return
    const tracks = band.querySelectorAll<HTMLElement>('.nw-track')
    if (tracks.length < 2 || typeof tracks[0].getAnimations !== 'function') return

    const sync = () => {
      const a = tracks[0].getAnimations()[0]
      const b = tracks[1].getAnimations()[0]
      if (!a || !b) return
      const ta = a.currentTime
      const tb = b.currentTime
      if (typeof ta === 'number' && typeof tb === 'number' && Math.abs(ta - tb) > 0.5) b.currentTime = ta
    }

    let timer = 0
    const io = new IntersectionObserver(([e]) => {
      window.clearInterval(timer)
      timer = 0
      if (e?.isIntersecting) {
        sync()
        timer = window.setInterval(sync, 250)
      }
    }, { rootMargin: '50% 0px' })
    io.observe(band)
    band.addEventListener('pointerleave', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      io.disconnect()
      window.clearInterval(timer)
      band.removeEventListener('pointerleave', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return <span ref={ref} hidden aria-hidden="true" />
}
