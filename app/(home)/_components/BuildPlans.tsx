'use client'
import { useRef, useState, type KeyboardEvent } from 'react'
import { LINKS, MONTHLY, PLANS, SITE_ONCE_FROM } from '@/content/home'
import { Pill, Tick } from '@/components/cream/bits'

const WAYS = [{ id: 'once', label: 'One-time' }, { id: 'monthly', label: 'Monthly' }] as const

/** Done for you, two ways to pay for the same work (owner 2026-12-23): packages paid once, or nothing
 *  upfront and a monthly price. Both are in the page's HTML; the switch only shows one of them. „No
 *  subscription. No lock-in.“ is true for the first way alone. Prices: content/assetra/site.ts, the
 *  same source as /web-eshop. */
export function BuildPlans() {
  const [on, setOn] = useState<(typeof WAYS)[number]['id']>('once')
  const list = useRef<HTMLDivElement>(null)
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const n = on === 'once' ? 1 : 0
    setOn(WAYS[n].id)
    list.current?.querySelectorAll('button')[n]?.focus()
  }
  return (
    <>
      <div className="cm-ways" role="tablist" aria-label="How you pay" ref={list} onKeyDown={key}>
        {WAYS.map((w) => <button key={w.id} type="button" role="tab" id={`way-${w.id}`} aria-selected={on === w.id} aria-controls={`pay-${w.id}`} tabIndex={on === w.id ? 0 : -1} onClick={() => setOn(w.id)}>{w.label}</button>)}
      </div>

      <div className="cm-way" role="tabpanel" id="pay-once" aria-labelledby="way-once" hidden={on !== 'once'}>
        <p className="ok"><Tick />No subscription. No lock-in.</p>
        <ul className="cm-plans">
          {PLANS.map((p) => (
            <li key={p.id} className={p.hot ? 'hot' : undefined}>
              {p.hot && <b className="tag">Most popular</b>}
              <h3>{p.name}</h3>
              <span>{p.who}</span>
              <p className="n"><b>{p.price}</b> CZK<small>/ one-time</small></p>
              <ul>{p.items.map((x, i) => <li key={x}><Tick />{p.id !== 'starter' && i === 0 ? <b>{x}</b> : x}</li>)}</ul>
              <Pill href={LINKS.contact} kind={p.hot ? 'go' : 'plain'} small data-talk="store" data-message={`I’m interested in the ${p.name} package (${p.price} CZK). `}>Get {p.name}</Pill>
            </li>
          ))}
        </ul>
        <p className="cm-fine">A company website without a shop starts at {SITE_ONCE_FROM} CZK. Hosting and care after the launch are paid separately.</p>
      </div>

      <div className="cm-way" role="tabpanel" id="pay-monthly" aria-labelledby="way-monthly" hidden={on !== 'monthly'}>
        <p className="ok"><Tick />Nothing upfront. At least {MONTHLY.months} months.</p>
        <ul className="cm-plans two">
          {MONTHLY.plans.map((p) => (
            <li key={p.id} className={p.hot ? 'hot' : undefined}>
              <h3>{p.name}</h3>
              <span>{p.who}</span>
              <p className="n"><b>{p.price}</b> CZK<small>/ month, {p.total} CZK over {MONTHLY.months} months</small></p>
              <ul>{p.items.map((x) => <li key={x}><Tick />{x}</li>)}</ul>
              <Pill href={LINKS.contact} kind={p.hot ? 'go' : 'plain'} small data-talk={p.talk} data-message={`I’m interested in the monthly ${p.name} plan (${p.price} CZK a month). `}>Get the {p.name.toLowerCase()}</Pill>
            </li>
          ))}
        </ul>
        <dl className="cm-ends">{MONTHLY.rules.map((r) => <div key={r.h}><dt>{r.h}</dt><dd>{r.t}</dd></div>)}</dl>
        <p className="cm-fine">The exact wording is in the <a className="cm-link" href={MONTHLY.terms}>terms, under Monthly plan</a>.</p>
      </div>
    </>
  )
}
