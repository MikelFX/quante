'use client'
import { useEffect } from 'react'

/** The phones run only while someone can see them, and their status bar shows the visitor's own time. */
export function PhoneLife() {
  useEffect(() => {
    const all = [...document.querySelectorAll<HTMLElement>('.cm-ph')]
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.toggleAttribute('data-live', e.isIntersecting)), { threshold: 0.15 })
    all.forEach((p) => io.observe(p))
    // the row of phones is swiped sideways, where a browser's lazy loading looks no further than the edge
    const row = document.querySelector('.cm-phones')
    const ahead = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      ahead.disconnect()
      row?.querySelectorAll('img').forEach((i) => { i.loading = 'eager' })
    }, { rootMargin: '600px 0px' })
    if (row) ahead.observe(row)
    const tick = () => {
      const now = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[ap]\.?m\.?$/i, '')
      document.querySelectorAll('.cm-ph [data-clock]').forEach((t) => { t.textContent = now })
    }
    tick()
    const t = setInterval(tick, 15_000)
    return () => { io.disconnect(); ahead.disconnect(); clearInterval(t) }
  }, [])
  return null
}
