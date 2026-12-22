'use client'
import { useEffect, useRef, useState } from 'react'
import { schedule, stateAt, stillFrame, type BatchState } from '@/lib/agency-batch'

// The batch picture of the overview's agency section (owner 2026-12-21: „vizuál dávky (mřížka 20
// obchodů, co se staví současně)“). It replays how a batch really runs (lib/generation/batch.ts):
// `size` briefs are queued, `concurrency` of them build at once and the next one starts as soon as a
// place frees up — never all of them at the same time. The run is sped up and labelled as a sample;
// the tiles are kinds of shops, not stores. It plays only while on screen; with reduced motion or
// animations off it stays on one frame (some done, `concurrency` building, the rest waiting), which is
// also what the server renders, so hydration never differs.

export interface BatchWords { building: string; done: string; queued: string; batch: string; sample: string }

const HOLD = 3600 // ms the finished batch stays before the run starts again

export function AgencyBatchRun({ size, concurrency, names, words }: { size: number; concurrency: number; names: string[]; words: BatchWords }) {
  const plan = schedule(size, concurrency)
  const end = Math.max(...plan.map((p) => p.end))
  const still = stillFrame(plan)
  const root = useRef<HTMLElement | null>(null)
  const [t, setT] = useState(still)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    if (calm()) return
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting && !calm()), { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!playing) return
    let start = performance.now() - t
    const id = window.setInterval(() => {
      let now = performance.now() - start
      if (now > end + HOLD) { start = performance.now(); now = 0 }
      setT(now)
    }, 100)
    return () => window.clearInterval(id)
    // `t` is read once, so the run goes on from the frame it stopped at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, end])

  const states = plan.map((p) => stateAt(p, t))
  const count = (s: BatchState) => states.filter((x) => x === s).length
  return (
    <figure className="q-ab-run glass" ref={root}>
      <figcaption>
        <span className="q-ab-cap">{words.batch}</span>
        <span className="q-ab-count" aria-hidden="true">
          <b data-st="building">{words.building} {count('building')}</b>
          <b data-st="done">{words.done} {count('done')}</b>
          <b data-st="queued">{words.queued} {count('queued')}</b>
        </span>
      </figcaption>
      {/* A picture of a run: the sentence beside it says what it shows. */}
      <ol className="q-ab-grid" aria-hidden="true">
        {plan.map((p, i) => {
          const st = states[i]
          const prog = st === 'done' ? 1 : st === 'building' ? Math.min(1, (t - p.start) / (p.end - p.start)) : 0
          return (
            <li key={i} data-st={st} style={{ '--h': (i * 47 + 20) % 360, '--p': prog.toFixed(3) } as React.CSSProperties}>
              <i className="q-ab-shop"><i /><i /><i /><i /></i>
              <span className="q-ab-k"><b>{String(i + 1).padStart(2, '0')}</b>{names[i % names.length]}</span>
              <i className="q-ab-bar" />
            </li>
          )
        })}
      </ol>
      <p className="q-ab-note">{words.sample}</p>
    </figure>
  )
}
