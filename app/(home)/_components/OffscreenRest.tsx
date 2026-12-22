'use client'
import { useEffect } from 'react'

/** Loops that nobody sees stand still: every element with `data-loop` gets the class `off` while it is
 *  outside the window (tools.css pauses its animations). */
export function OffscreenRest() {
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '80px' })
    document.querySelectorAll('.cm [data-loop]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  return null
}
