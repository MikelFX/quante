'use client'
import { useState } from 'react'
import { N } from '@/content/tools'

const CPUS = [1, 2, 4] as const
const nice = (x: number) => (x >= 100 ? String(Math.round(x)) : x >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/\.?0+$/, '')

/** The taxi meter: minutes × vCPUs × runs, plus what each command costs, in credits. */
export function Meter() {
  const [min, setMin] = useState(10)
  const [cpu, setCpu] = useState<number>(2)
  const [runs, setRuns] = useState(20)
  const OPS = 12
  const units = runs * (Math.max(1, min) * cpu + OPS * N.boxOp)
  const credits = units / N.boxMinutes
  return (
    <div className="cm-meter">
      <div className="face" aria-live="polite">
        <span>Fare</span>
        <b>{nice(credits)}</b>
        <u>{credits === 1 ? 'credit' : 'credits'}</u>
        <small>{nice(units)} vCPU-minutes, or {(units / N.boxMinutesUsd).toFixed(2)} USD paid by the agent</small>
      </div>
      <div className="keys">
        <label>Minutes per job<input type="range" min={1} max={N.boxLife} value={min} onChange={(e) => setMin(Number(e.target.value))} /><b>{min}</b></label>
        <label>Jobs<input type="range" min={1} max={200} value={runs} onChange={(e) => setRuns(Number(e.target.value))} /><b>{runs}</b></label>
        <div role="group" aria-label="Size of the machine">{CPUS.map((c) => <button key={c} type="button" aria-pressed={cpu === c} onClick={() => setCpu(c)}>{c} vCPU{c > 1 ? 's' : ''}<small>{c * 2} GB</small></button>)}</div>
      </div>
      <p className="cm-fine">Counted with {OPS} commands per job. You reserve the time when you start, and what you don’t use comes back.</p>
    </div>
  )
}
