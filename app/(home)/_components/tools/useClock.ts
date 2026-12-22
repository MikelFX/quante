'use client'
import { useEffect, useRef, useState } from 'react'

/** A looping clock for the small scenes: milliseconds since the loop began, ticking only while `ref` is
 *  on screen. `still` = the frame the server renders and the one that stays when motion is off. */
export function useClock<T extends HTMLElement>(length: number, still: number) {
  const ref = useRef<T>(null)
  const [t, setT] = useState(still)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!playing) return
    let start = performance.now() - t
    const id = setInterval(() => {
      let now = performance.now() - start
      if (now >= length) { start = performance.now(); now = 0 }
      setT(now)
    }, 90)
    return () => clearInterval(id)
    // `t` is read once: the loop goes on from the frame where it stopped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, length])
  return { ref, t, playing }
}
