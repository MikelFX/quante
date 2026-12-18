'use client'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

// One walk through Quante on one screen (owner 2026-12-11: „jedna vodorovná linka se šesti uzly, po
// které projde HLÍNA, a stejné pořadí všude“). A rail of the six modules in the flow order
// (Qscan → Generate → Qdit → Qgent → Qads → Qails, the order of `modules` everywhere); the sample
// store HLÍNA is a token on the rail that moves to the picked node, and under the rail one panel
// shows that step: the HLÍNA demo (ModuleVisual story, server-rendered and handed in) and what the
// module does, what the free credits cover there and the way in. While the section is on screen
// the walk moves on by itself every STEP_MS; any click, key or hover stops that for good. With
// reduced motion or animations off nothing moves by itself.

export interface JourneyStep {
  slug: string
  num: string
  /** the visual of the step (ModuleVisual story) */
  visual: ReactNode
  body: ReactNode
  /** the module's name on the node */
  name: string
  /** what the step does, under the name (Převod, Stavba …) */
  title: string
  /** a module that is not out yet (Qails): muted node with a dashed outline + this tag (owner 2026-12-18) */
  soon?: string
}

export const STEP_MS = 7000

export function QuanteJourney({ steps, railLabel, token = 'HLÍNA' }: { steps: JourneyStep[]; railLabel: string; token?: string }) {
  const [active, setActive] = useState(0)
  const [auto, setAuto] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const uid = useId()

  // Auto-advance only while on screen, with motion allowed, until the visitor takes over.
  const [taken, setTaken] = useState(false)
  useEffect(() => {
    const el = root.current
    if (!el || taken || typeof IntersectionObserver === 'undefined') return
    const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    if (still()) return
    const io = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !still()), { threshold: 0.45 })
    io.observe(el)
    return () => io.disconnect()
  }, [taken])
  useEffect(() => {
    if (!auto || taken) return
    const t = window.setTimeout(() => setActive((a) => (a + 1) % steps.length), STEP_MS)
    return () => window.clearTimeout(t)
  }, [auto, taken, active, steps.length])

  const take = useCallback(() => { setTaken(true); setAuto(false) }, [])
  const pick = (i: number, focus = false) => {
    take()
    setActive(i)
    if (focus) tabs.current[i]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = steps.length
    const to = e.key === 'ArrowRight' ? (active + 1) % n : e.key === 'ArrowLeft' ? (active - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    pick(to, true)
  }

  return (
    <div
      className="qj"
      ref={root}
      data-active={active}
      data-auto={auto && !taken ? '' : undefined}
      data-soon-last={steps[steps.length - 1]?.soon ? '' : undefined}
      style={{ '--i': active, '--n': steps.length } as React.CSSProperties}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') take() }}
      onFocusCapture={take}
    >
      <div className="qj-rail" role="tablist" aria-label={railLabel} onKeyDown={onKey}>
        <span className="qj-line" aria-hidden="true"><i /></span>
        <span className="qj-token" aria-hidden="true"><i />{token}</span>
        {steps.map((s, i) => (
          <button
            key={s.slug}
            ref={(el) => { tabs.current[i] = el }}
            type="button"
            role="tab"
            id={`${uid}-t${i}`}
            aria-controls={`${uid}-p`}
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            className="qj-node"
            data-done={i < active ? '' : undefined}
            data-soon={s.soon ? '' : undefined}
            onClick={() => pick(i)}
          >
            <span className="qj-dot" aria-hidden="true" />
            <b>{s.num}</b>
            <span className="qj-nm">{s.name}</span>
            <small>{s.title}</small>
            {s.soon && <em className="qj-soon">{s.soon}</em>}
          </button>
        ))}
      </div>
      <div className="qj-panel" role="tabpanel" id={`${uid}-p`} aria-labelledby={`${uid}-t${active}`}>
        <div className="qj-frame prod">
          {steps.map((s, i) => (
            <div key={s.slug} className="qj-v" hidden={i !== active}>{s.visual}</div>
          ))}
        </div>
        <div className="qj-body" key={steps[active].slug}>{steps[active].body}</div>
      </div>
    </div>
  )
}
