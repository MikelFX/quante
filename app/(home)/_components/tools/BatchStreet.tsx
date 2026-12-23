'use client'
import { useHomeT } from '@/content/home-i18n/client'
import { useMemo } from 'react'
import { N, SHOP_KINDS } from '@/content/tools'
import { schedule, stateAt, stillFrame } from '@/lib/agency-batch'
import { useClock } from './useClock'

const PLAN = schedule(N.batch, N.atOnce)
const END = Math.max(...PLAN.map((p) => p.end))
const AWNING = ['#ff7436', '#e0317f', '#2f7dd1', '#1f8a4c', '#8a4fc4', '#f0b429'] as const
const WALL = ['#fffaf1', '#fbdc7b', '#f9c3d6', '#bfe3c3', '#b3d3f6', '#e2ccf2'] as const

function Shop({ i }: { i: number }) {
  const a = AWNING[i % AWNING.length], w = WALL[(i * 5 + 2) % WALL.length], tall = i % 3 === 1
  const top = tall ? 26 : 52
  return (
    <svg viewBox="0 0 120 170" aria-hidden="true" stroke="#0d0c0b" strokeWidth="3" strokeLinejoin="round">
      <path d={`M10 ${top}h100V168H10z`} fill={w} />
      {tall && <path d="M28 42h20v24H28zM72 42h20v24H72z" fill="#fffdf8" />}
      <path d="M22 122h46v26H22zM78 118h22v50H78z" fill="#fffdf8" />
      {[0, 1, 2, 3, 4].map((k) => <path key={k} d={`M${5 + k * 22} 84h22v16a11 11 0 0 1-22 0z`} fill={k % 2 ? '#fffdf8' : a} />)}
    </svg>
  )
}

/** Twenty briefs become a street of twenty shops, five building at a time (lib/agency-batch.ts keeps
 *  the same rule as the real queue). The clock is sped up and the page says so. */
export function BatchStreet() {
  const { t: tr } = useHomeT()
  const { ref, t } = useClock<HTMLDivElement>(END + 4200, stillFrame(PLAN))
  const states = useMemo(() => PLAN.map((p) => stateAt(p, t)), [t])
  const done = states.filter((s) => s === 'done').length
  return (
    <div className="cm-street" ref={ref}>
      <ol role="img" aria-label={`${N.batch} shops building in a batch, ${N.atOnce} at a time`}>
        {SHOP_KINDS.slice(0, N.batch).map((k, i) => (
          <li key={k} className={states[i]}>
            <span><Shop i={i} /></span>
            <b>{tr(k)}</b>
          </li>
        ))}
      </ol>
      <p aria-hidden="true"><b>{done}</b> {tr(`of ${N.batch} open`)}</p>
    </div>
  )
}
