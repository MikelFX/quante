'use client'
import { useRef, useState, type KeyboardEvent } from 'react'
import type { MONTHLY as MonthlyEn, Plan } from '@/content/home'
import { useHomeT } from '@/content/home-i18n/client'
import { Pill, Tick } from '@/components/cream/bits'

const WAYS = [{ id: 'once', label: 'One-time' }, { id: 'monthly', label: 'Monthly' }] as const

/** Done for you, two ways to pay for the same work (owner 2026-12-23): packages paid once, or nothing
 *  upfront and a monthly price. Both are in the page's HTML; the switch only shows one of them. „No
 *  subscription. No lock-in.“ is true for the first way alone. Prices: content/assetra/site.ts, the
 *  same source as /web-eshop. `plans` and `monthly` come translated from the server (Pricing.tsx), so
 *  the big dictionary never goes to the browser. */
export function BuildPlans({ plans, monthly, contact, siteFrom }: { plans: readonly Plan[]; monthly: typeof MonthlyEn; contact: string; siteFrom: string }) {
  const { t, href, lang } = useHomeT()
  const [on, setOn] = useState<(typeof WAYS)[number]['id']>('once')
  const list = useRef<HTMLDivElement>(null)
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const n = on === 'once' ? 1 : 0
    setOn(WAYS[n].id)
    list.current?.querySelectorAll('button')[n]?.focus()
  }
  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m)
  return (
    <>
      <div className="cm-ways" role="tablist" aria-label={t('How you pay')} ref={list} onKeyDown={key}>
        {WAYS.map((w) => <button key={w.id} type="button" role="tab" id={`way-${w.id}`} aria-selected={on === w.id} aria-controls={`pay-${w.id}`} tabIndex={on === w.id ? 0 : -1} onClick={() => setOn(w.id)}>{t(w.label)}</button>)}
      </div>

      <div className="cm-way" role="tabpanel" id="pay-once" aria-labelledby="way-once" hidden={on !== 'once'}>
        <p className="ok"><Tick />{t('No subscription. No lock-in.')}</p>
        <ul className="cm-plans">
          {plans.map((p) => (
            <li key={p.id} className={p.hot ? 'hot' : undefined}>
              {p.hot && <b className="tag">{t('Most popular')}</b>}
              <h3>{p.name}</h3>
              <span>{p.who}</span>
              <p className="n"><b>{p.price}</b> {t('CZK')}<small>{t('/ one-time')}</small></p>
              <ul>{p.items.map((x, i) => <li key={x}><Tick />{p.id !== 'starter' && i === 0 ? <b>{x}</b> : x}</li>)}</ul>
              <Pill href={contact} kind={p.hot ? 'go' : 'plain'} small data-talk="store" data-message={fill(t('I’m interested in the {name} package ({price} CZK). '), { name: p.name, price: p.price })}>{fill(t('Get {name}'), { name: p.name })}</Pill>
            </li>
          ))}
        </ul>
        <p className="cm-fine">{fill(t('A company website without a shop starts at {price} CZK. Hosting and care after the launch are paid separately.'), { price: siteFrom })}</p>
      </div>

      <div className="cm-way" role="tabpanel" id="pay-monthly" aria-labelledby="way-monthly" hidden={on !== 'monthly'}>
        <p className="ok"><Tick />{t(`Nothing upfront. At least ${monthly.months} months.`)}</p>
        <ul className="cm-plans two">
          {monthly.plans.map((p) => (
            <li key={p.id} className={p.hot ? 'hot' : undefined}>
              <h3>{p.name}</h3>
              <span>{p.who}</span>
              <p className="n"><b>{p.price}</b> {t('CZK')}<small>{fill(t('/ month, {total} CZK over {months} months'), { total: p.total, months: String(monthly.months) })}</small></p>
              <ul>{p.items.map((x) => <li key={x}><Tick />{x}</li>)}</ul>
              <Pill href={contact} kind={p.hot ? 'go' : 'plain'} small data-talk={p.talk} data-message={fill(t('I’m interested in the monthly {name} plan ({price} CZK a month). '), { name: p.name, price: p.price })}>{fill(t('Get the {plan}'), { plan: lang === 'de' ? p.name : p.name.toLowerCase() })}</Pill>
            </li>
          ))}
        </ul>
        <dl className="cm-ends">{monthly.rules.map((r) => <div key={r.h}><dt>{r.h}</dt><dd>{r.t}</dd></div>)}</dl>
        <p className="cm-fine">{t('The exact wording is in the')} <a className="cm-link" href={href(monthly.terms)}>{t('terms, under Monthly plan')}</a>.</p>
      </div>
    </>
  )
}
