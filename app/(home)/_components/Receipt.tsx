'use client'
import Image from 'next/image'
import { useState } from 'react'
import { COST, LINKS } from '@/content/home'
import { CREDIT_PROMO } from '@/lib/credit-packs'
import { CALC_GOALS, DEFAULT_GOALS, goalCalc, type CalcGoalId, type GoalPart } from '@/lib/quante-calc'
import { Pill } from '@/components/cream/bits'
import { usePromo } from './Packs'
import { Section } from './Section'

const GOAL: Record<CalcGoalId, { name: string; img: string }> = {
  store: { name: 'A new store', img: 'i-studio' },
  move: { name: 'My old shop, made new', img: 'cube' },
  edits: { name: '10 changes in the chat', img: 'i-edit' },
  review: { name: 'An audit by 20 agents', img: 'i-audit' },
  photos: { name: '8 photo ads', img: 'i-ads' },
  preview: { name: 'A 5-second video, draft', img: 'i-ads' },
  final: { name: 'A 5-second video, 1080p', img: 'i-ads' },
}
const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`
const UNIT = { seconds: (n: number) => `${n} s`, photo: (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`, edit: (n: number) => `${n} ${n === 1 ? 'edit' : 'edits'}` }
/** One row of a goal's sum, „5 s × 6“ or „Preparation of the set“: the same numbers the price list prints. */
const partName = (x: GoalPart) => (x.kind === 'prep' ? 'Preparation of the set' : `${UNIT[x.unit](x.count)} × ${credits(x.each)}`)

/** Pick what you want to do, read the bill: lib/quante-calc.ts sums it from the code that charges. */
export function Receipt() {
  const [picked, setPicked] = useState<readonly CalcGoalId[]>(DEFAULT_GOALS)
  const promo = usePromo()
  const r = goalCalc(picked, { promoPercent: promo ? CREDIT_PROMO.percent : 0 })
  const flip = (id: CalcGoalId) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <Section id="cost" paper="yellow" torn={71} className="cm-cost">
      <div className="cm-text">
        <h2>What will <em>it cost?</em></h2>
        <p>Tick what you want to do. The till adds it up.</p>
        <ul className="cm-goals">
          {CALC_GOALS.map((g) => (
            <li key={g.id}>
              <button type="button" aria-pressed={picked.includes(g.id)} onClick={() => flip(g.id)}>
                <Image src={`/home/${GOAL[g.id].img}.webp`} alt="" width={460} height={430} sizes="60px" />
                {GOAL[g.id].name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="cm-till">
        <div className="cm-bill" aria-live="polite">
          <p className="shop">assetradigital</p>
          {r.lines.length ? (
            <>
              <ul>
                {r.lines.map((l) => (
                  <li key={l.id} className={l.parts.length ? 'has-parts' : undefined}>
                    <span>{GOAL[l.id].name}</span><b>{l.credits}</b>
                    {l.parts.length > 0 && (
                      <ul className="parts">{l.parts.map((x, i) => <li key={i}><span>{partName(x)}</span><b>{x.credits}</b></li>)}</ul>
                    )}
                  </li>
                ))}
              </ul>
              <p className="sum"><span>Together</span><b>{credits(r.total)}</b></p>
              <p><span>Free to start with</span><b>−{r.free}</b></p>
              <p className="pay">
                <span>{r.pack ? 'You buy' : 'You pay'}</span>
                <b>{r.pack ? `${r.pack.count > 1 ? `${r.pack.count} × ` : ''}${(r.pack.priceCents / r.pack.count / 100).toFixed(2)} USD` : 'nothing'}</b>
              </p>
              <p className="note">{r.pack ? `${credits(r.pack.credits)}${promo ? ' with the December extra' : ''}, ${r.pack.credits - r.need} left for next time.` : `${credits(COST.free - r.free)} left for next time.`}</p>
            </>
          ) : <p className="none">Nothing in the basket yet.</p>}
          <i className="bars" aria-hidden="true" />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bag" src="/home/bag-orange.svg" alt="" width={190} height={181} loading="lazy" />
      </div>
      <div className="go"><Pill href={LINKS.start}>Start for free</Pill></div>
    </Section>
  )
}
