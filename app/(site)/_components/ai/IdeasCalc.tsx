'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '@ad/ui'
import { aiIdeas } from '@/content/assetra/ai'
import { cta } from '@/content/assetra/site'
import { LIMITS, daysWord, ideaMessage, range, readNumber, savings } from '@/lib/assetra/ideas'
import { offerPrefill } from '../qgent/prefill'

type Idea = { title: string; what: string; task: string; hours: number; save: readonly [number, number] }
const OWN = aiIdeas.items.length

/**
 * „Nápady“ (homepage): every idea is a button that opens the savings calculator next to the list
 * (below it on phones). „Poslat poptávku s tímto nápadem“ fills the lead form in #kontakt with the
 * idea and the estimate — the visitor adds a contact and sends it there, so inquiries go where they
 * always went (POST /api/leads, source 'napad'). Nothing is sent from here.
 */
export function IdeasCalc() {
  const ideas: Idea[] = aiIdeas.items
  const [pick, setPick] = useState(0)
  const idea: Idea = pick === OWN ? aiIdeas.own : ideas[pick]
  const [hours, setHours] = useState(String(ideas[0].hours))
  const [hoursTouched, setHoursTouched] = useState(false)
  const [people, setPeople] = useState('1')
  const [rate, setRate] = useState('')
  const [own, setOwn] = useState('')
  const calcRef = useRef<HTMLDivElement>(null)
  const uid = useId()

  const h = readNumber(hours)
  const p = readNumber(people)
  const r = readNumber(rate)
  const input = {
    hoursPerWeek: Number.isFinite(h) ? Math.min(h, LIMITS.hours.max) : 0,
    people: Number.isFinite(p) ? Math.max(1, Math.round(Math.min(p, LIMITS.people.max))) : 1,
    rate: Number.isFinite(r) ? Math.min(r, LIMITS.rate.max) : 0,
  }
  const result = useMemo(() => savings({ ...input, save: idea.save }), [input.hoursPerWeek, input.people, input.rate, idea.save]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (i: number) => {
    setPick(i)
    const next: Idea = i === OWN ? aiIdeas.own : ideas[i]
    if (!hoursTouched) setHours(String(next.hours))
    // On a phone the calculator sits under the list: bring it up.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
      requestAnimationFrame(() => calcRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
    }
  }

  const send = () => {
    const zprava = ideaMessage({ idea: idea.title, own: pick === OWN ? own : '', ...input, result })
    offerPrefill({ jmeno: '', kontakt: '', potreba: 'AI řešení', zprava, via: 'napad' })
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    document.getElementById(cta.target)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  const num = (i: number) => String(i + 1).padStart(2, '0')

  return (
    <div className="ix">
      <ul className="ai-ideas ix-list" aria-label="Nápady na automatizaci">
        {ideas.map((it, i) => (
          <li key={it.title} className="glass rv" data-on={pick === i || undefined}>
            <button type="button" className="ix-i" aria-pressed={pick === i} aria-controls={`${uid}-calc`} onClick={() => choose(i)}>
              <b>{num(i)}</b>
              <span>{it.title}</span>
              <i aria-hidden="true">{it.save[0]}–{it.save[1]} %</i>
            </button>
          </li>
        ))}
        <li className="ai-more rv" data-on={pick === OWN || undefined}>
          <button type="button" className="ix-i" aria-pressed={pick === OWN} aria-controls={`${uid}-calc`} onClick={() => choose(OWN)}>
            <b>+</b>
            <span>{aiIdeas.own.title}</span>
            <i aria-hidden="true">Spočítat</i>
          </button>
        </li>
      </ul>

      <div className="ix-calc glass rv" id={`${uid}-calc`} ref={calcRef} role="region" aria-label="Kalkulačka úspory hodin">
        <p className="ix-k">{pick === OWN ? 'Váš nápad' : `Nápad ${num(pick)}`} · kalkulačka úspory</p>
        <h3 className="ix-t">{idea.title}</h3>
        <p className="ix-what">{idea.what}</p>

        {pick === OWN && (
          <label className="fl ix-own">
            <span>Co by AI měla dělat?</span>
            <input type="text" name="napad" maxLength={600} placeholder="Např. párovat platby z banky s objednávkami" value={own} onChange={(e) => setOwn(e.target.value)} />
          </label>
        )}

        <div className="ix-in">
          <label className="fl">
            <span>Hodin týdně</span>
            <input type="text" inputMode="decimal" name="hodiny" value={hours} maxLength={5}
              onChange={(e) => { setHours(e.target.value); setHoursTouched(true) }} />
            <small>Kolik jeden člověk stráví na {idea.task}</small>
          </label>
          <label className="fl">
            <span>Kolik lidí</span>
            <input type="text" inputMode="numeric" name="lide" value={people} maxLength={3} onChange={(e) => setPeople(e.target.value)} />
            <small>Kdo tu práci dnes dělá</small>
          </label>
          <label className="fl">
            <span>Kč za hodinu</span>
            <input type="text" inputMode="decimal" name="sazba" value={rate} maxLength={6} placeholder="nepovinné" onChange={(e) => setRate(e.target.value)} />
            <small>Co vás hodina práce stojí</small>
          </label>
        </div>

        <div className="ix-out" aria-live="polite">
          <p className="ix-big"><strong>{range(result.hoursLo, result.hoursHi)} h</strong> měsíčně by mohlo zbýt na jinou práci</p>
          <p className="ix-sub">
            To je zhruba {range(result.daysLo, result.daysHi)} {daysWord(result.daysHi)} z dnešních {result.hoursNow} h měsíčně
            {result.czkLo != null && result.czkHi != null && <>, tedy <strong>≈ {range(result.czkLo, result.czkHi)} Kč</strong> měsíčně</>}.
          </p>
        </div>

        <p className="ix-note">
          Odhad, ne slib: u takové práce AI obvykle převezme {result.saveLo}–{result.saveHi} % času. Skutečnou úsporu spočítáme na vašich datech při konzultaci zdarma.
        </p>
        <Button variant="pri" arrow onClick={send}>Poslat poptávku s tímto nápadem</Button>
        <p className="ix-fine">Nápad a výpočet se vloží do formuláře níž. Doplníte kontakt a odešlete sami.</p>
      </div>
    </div>
  )
}
