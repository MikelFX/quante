'use client'
import { useEffect, useRef, useState } from 'react'
import { N, thousands } from '@/content/tools'
import { agencyCalc, cleanMonth, MONTH_LIMITS, MONTH_PRESETS, type MonthInput } from '@/lib/agency-calc'
import { PRO_PLAN } from '@/lib/config'

// A month of work priced three ways: credits, Pro (not on sale; the click only counts interest) and
// Agency. All the maths is lib/agency-calc.ts, which reads the prices from the code that charges.
type Field = 'stores' | 'edits' | 'photos' | 'videos' | 'reviews' | 'hosted'
const FIELDS: ReadonlyArray<readonly [Field, string, number]> = [['stores', 'New stores', 1], ['edits', 'Chat edits', 10], ['photos', 'Ad photos', 10], ['videos', 'Ad videos, 10 s', 2], ['reviews', 'Audits', 1], ['hosted', 'Stores we host', 1]]
const PRESET = { freelancer: 'Freelancer', studio: 'Small studio', agency: 'Agency' } as const
const usd = (cents: number) => thousands(Math.round(cents / 100))
const OVER = { generations: 'stores', videoSeconds: 'seconds of video', photos: 'photos' } as const

export function MonthCalc() {
  const [input, setInput] = useState<MonthInput>(() => cleanMonth(MONTH_PRESETS[1].input))
  const [preset, setPreset] = useState<string>(MONTH_PRESETS[1].id)
  const [told, setTold] = useState(false)
  const seen = useRef(false)
  const r = agencyCalc(input)
  const set = (k: Field, v: number) => { setPreset(''); setInput(cleanMonth({ ...input, videoSeconds: 10, videoQuality: 'final', [k]: v })) }
  const tell = (event: 'view' | 'click') => fetch('/api/pricing/interest', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ plan: 'pro', event, locale: 'en', credits: r.credits, hosted: input.hosted }),
  }).catch(() => {})
  useEffect(() => {
    if (r.best !== 'pro' || seen.current) return
    seen.current = true
    void tell('view')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.best])
  const ways = [
    { id: 'credits', name: 'Credits', cents: r.creditsWayCents, note: `${thousands(r.credits)} credits${input.hosted ? ` and hosting for ${input.hosted}` : ''}` },
    { id: 'pro', name: 'Pro', cents: r.pro.cents, note: `coming soon, ${thousands(PRO_PLAN.credits)} credits and ${PRO_PLAN.hostedStores} hosted stores inside` },
    { id: 'agency', name: 'Agency', cents: r.agencyMonthlyCents, note: 'everything here included' },
  ] as const
  const top = Math.max(...ways.map((w) => w.cents), 1)
  const second = Math.min(...ways.filter((w) => w.id !== r.best).map((w) => w.cents))
  const best = ways.find((w) => w.id === r.best)!
  const save = second - best.cents
  return (
    <div className="cm-month">
      <div className="in">
        <div className="cm-tabs" role="group" aria-label="A typical month">
          {MONTH_PRESETS.map((p) => <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => { setPreset(p.id); setInput(cleanMonth(p.input)) }}>{PRESET[p.id]}</button>)}
        </div>
        <ul>
          {FIELDS.map(([k, label, step]) => (
            <li key={k}>
              <label htmlFor={`cm-m-${k}`}>{label}</label>
              <button type="button" aria-label={`Fewer: ${label}`} disabled={input[k] <= 0} onClick={() => set(k, input[k] - step)}>−</button>
              <input id={`cm-m-${k}`} type="number" inputMode="numeric" min={0} max={MONTH_LIMITS[k]} value={input[k]} onChange={(e) => set(k, Number(e.target.value))} />
              <button type="button" aria-label={`More: ${label}`} disabled={input[k] >= MONTH_LIMITS[k]} onClick={() => set(k, input[k] + step)}>+</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="out">
        <p className="win" aria-live="polite">{r.creditsWayCents === 0 ? 'Tell us what you do in a month.' : <>{best.name} {save > 0 ? <>{best.id === 'pro' ? 'would save' : 'saves'} you <b>{usd(save)} USD</b> a month.</> : 'comes out the same.'}</>}</p>
        <ul>
          {ways.map((w) => (
            <li key={w.id} className={w.id === r.best ? 'best' : undefined} style={{ '--w': `${Math.max(9, (w.cents / top) * 100)}%` } as React.CSSProperties}>
              <span><b>{w.name}</b><small>{w.note}</small></span>
              <i><u>{usd(w.cents)} USD</u></i>
            </li>
          ))}
        </ul>
        {r.best === 'pro' && (
          <p className="soon">
            {told ? 'Thanks, noted. Until Pro is here, credits work just fine.' : <>Pro isn’t on sale yet. <button type="button" className="cm-link" onClick={() => { setTold(true); void tell('click') }}>I’d want it</button> only counts your interest, you pay nothing.</>}
          </p>
        )}
        {r.overFairUse.length > 0 && <p className="soon">That many {r.overFairUse.map((k) => OVER[k]).join(' and ')} is more than Agency’s fair use.</p>}
        <p className="cm-fine">Credits at their standard price in the cheapest mix of packs, hosting at {N.hostMonth} USD a store a month. Agency paid monthly.</p>
      </div>
    </div>
  )
}
