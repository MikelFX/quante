'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ElSkladStep } from '@/content/assetra/el-sklad'
import { useWebT } from '@/content/assetra/i18n/client'

// The phone tour on /el-sklad (owner, 2026-12-03: "uděláno na mobile jako prohlídka"): one real screen
// of the app per step, in a phone, with the steps beside it (below it on phones). It moves on by itself
// every STEP_MS while it is on screen and nobody is pointing at or focused in it; a tap on a step, the
// arrows or a swipe on the phone jump there. With reduced motion or animations off (data-motion="off")
// it never moves by itself and screens swap without a fade. Light and dark screenshots follow the
// website's theme (.br-dk / .br-lt in site.css).

const STEP_MS = 5200
const still = () =>
  document.documentElement.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** `steps` come translated from the page (content/assetra/el-sklad.ts `tour.steps`). */
export function ElSkladTour({ steps }: { steps: readonly ElSkladStep[] }) {
  const { t, tf } = useWebT()
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const visible = useRef(false)
  const held = useRef(false)
  const touch = useRef<number | null>(null)
  const list = useRef<HTMLOListElement>(null)

  const sync = useCallback(() => {
    setPlaying(visible.current && !held.current && document.visibilityState === 'visible' && !still())
  }, [])

  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; sync() }, { threshold: 0.35 })
    io.observe(el)
    document.addEventListener('visibilitychange', sync)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync) }
  }, [sync])

  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setAt((i) => (i + 1) % steps.length), STEP_MS)
    return () => window.clearTimeout(t)
  }, [playing, at, steps.length])

  // Phones: the steps are one scrolling row of chips; keep the current one in view (the row only, never the page).
  useEffect(() => {
    const ol = list.current
    const li = ol?.children[at] as HTMLElement | undefined
    if (!ol || !li || ol.scrollWidth <= ol.clientWidth) return
    ol.scrollTo({ left: li.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2, behavior: still() ? 'auto' : 'smooth' })
  }, [at])

  const hold = (on: boolean) => { held.current = on; sync() }
  const go = (i: number) => setAt((i + steps.length) % steps.length)
  const cur = steps[at]

  return (
    <div
      ref={root}
      className="et"
      data-playing={playing ? 'true' : 'false'}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') hold(true) }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') hold(false) }}
      onFocus={() => hold(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hold(false) }}
    >
      <div className="et-stage">
        <div className="glow" aria-hidden="true" />
        <div
          className="br-ph et-ph"
          role="img"
          aria-label={tf('El. Sklad, krok {n} z {total}: {title}', { n: at + 1, total: steps.length, title: cur.title })}
          onTouchStart={(e) => { touch.current = e.touches[0].clientX }}
          onTouchEnd={(e) => {
            const x0 = touch.current; touch.current = null
            if (x0 == null) return
            const dx = e.changedTouches[0].clientX - x0
            if (Math.abs(dx) > 40) go(at + (dx < 0 ? 1 : -1))
          }}
        >
          {steps.map((s, i) => (
            <span key={s.src} className="et-scr" data-on={i === at ? 'true' : 'false'} aria-hidden="true">
              <Image className="br-dk" src={s.dark} alt="" width={780} height={1688} sizes="(max-width: 900px) 62vw, 300px" priority={i === 0} loading={i === 0 ? undefined : 'lazy'} />
              <Image className="br-lt" src={s.src} alt="" width={780} height={1688} sizes="(max-width: 900px) 62vw, 300px" loading="lazy" />
            </span>
          ))}
        </div>
        <div className="et-nav">
          <button type="button" className="et-arr" onClick={() => go(at - 1)} aria-label={t('Předchozí krok')}>‹</button>
          <span className="et-count" aria-live="polite">{String(at + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
          <button type="button" className="et-arr" onClick={() => go(at + 1)} aria-label={t('Další krok')}>›</button>
        </div>
      </div>
      <ol className="et-steps" ref={list}>
        {steps.map((s, i) => (
          <li key={s.src} data-on={i === at ? 'true' : 'false'}>
            <button type="button" onClick={() => go(i)} aria-current={i === at ? 'step' : undefined}>
              <b>{String(i + 1).padStart(2, '0')}</b>
              <span className="et-t">{s.title}</span>
              <span className="et-x">{s.text}</span>
              {i === at && playing && <i className="et-bar" key={at} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
      <p className="et-cur" aria-hidden="true"><b>{cur.title}</b>{cur.text}</p>
    </div>
  )
}
