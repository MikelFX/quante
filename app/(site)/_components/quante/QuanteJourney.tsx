'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'

// One walk through Quante (owner 2026-12-10: „Moduly se na stránce představují třikrát“ — as cards,
// as steps 01–06 and four of them again as goals). Now once: the HLÍNA demo sticks on the left
// (on phones at the top) and the steps Qscan → Generate → Qdit → Qgent → Qads → Qails scroll past
// on the right; the step in the middle of the screen picks the demo. Each step carries what the
// card, the step and the goal card said: what the module does, what the free credits cover there,
// the way in and the module page. The demos are server-rendered (ModuleVisual) and handed in; only
// the active one is displayed, so its CSS loop starts from the beginning when it comes on.

export interface JourneyStep {
  slug: string
  num: string
  /** the visual of the step (ModuleVisual story) */
  visual: ReactNode
  body: ReactNode
  /** label of the dot under the demo */
  name: string
}

export function QuanteJourney({ steps, dotsLabel }: { steps: JourneyStep[]; dotsLabel: string }) {
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLOListElement | null>(null)

  useEffect(() => {
    const list = listRef.current
    if (!list || typeof IntersectionObserver === 'undefined') return
    const items = Array.from(list.querySelectorAll<HTMLElement>('[data-step]'))
    // A thin band across the middle of the reading area: the step crossing it is the active one.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step))
      },
      { rootMargin: '-55% 0px -40% 0px' },
    )
    items.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const go = (i: number) => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-step="${i}"]`)
    if (!el) return
    setActive(i)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }

  return (
    <div className="qj" data-active={active}>
      <div className="qj-stage">
        <div className="qj-frame prod glass">
          {steps.map((s, i) => (
            <div key={s.slug} className="qj-v" data-on={i === active ? '' : undefined} hidden={i !== active}>
              {s.visual}
            </div>
          ))}
        </div>
        <div className="qj-dots" role="group" aria-label={dotsLabel}>
          {steps.map((s, i) => (
            <button key={s.slug} type="button" aria-current={i === active ? 'step' : undefined} onClick={() => go(i)}>
              <b>{s.num}</b><span>{s.name}</span>
            </button>
          ))}
        </div>
      </div>
      <ol className="qj-steps" ref={listRef}>
        {steps.map((s, i) => (
          <li key={s.slug} className="qj-step" data-step={i} data-on={i === active ? '' : undefined}>
            {s.body}
          </li>
        ))}
      </ol>
    </div>
  )
}
