'use client'

import { useEffect, useRef } from 'react'

/** A silent looping clip that plays only while it is on screen; its poster stands still otherwise
 *  (animations off, reduced motion, no JavaScript). */
export function Clip({ src, poster, label, width, height }: { src: string; poster: string; label: string; width: number; height: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {})
      else v.pause()
    }, { threshold: 0.25 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return <video ref={ref} src={src} poster={poster} aria-label={label} width={width} height={height} muted loop playsInline preload="none" />
}
