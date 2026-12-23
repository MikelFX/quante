'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { displayAddress, type AuditCheck } from '@/lib/assetra/web-audit'
import { clsText, rating, seconds, type MobileReport, type Rating } from '@/lib/mobile-speed'
import { LINKS } from '@/content/home-links'
import { Arrow } from '@/components/cream/bits'
import { useHomeT } from '@/content/home-i18n/client'

// The free check of any website (owner 2026-12-21, moved here with the new homepage): the page facts
// come back in a second or two, Google's phone score in 10–40 s, both from POST /api/web-audit.
// `/?web=<address>#audit` fills the field and runs it by itself: the link a written offer carries.
// On the homepage the field sits in the hero (`<HeroCheck />`, owner 2026-12-23: the strongest first
// step for a business with an old site) and the answer opens in its own sheet right under it
// (`<SiteCheck field={false} />`); both talk through one window event. Without JavaScript the hero
// form is a plain GET to `/?web=…#audit`, which runs the same check once the page is back.
type Page = { url: string; checks: AuditCheck[] } | { error: string } | null
type Speed = { report: MobileReport | null } | null

const SAYS: Record<AuditCheck['id'], [ok: string, bad: string]> = {
  https: ['Secure connection (HTTPS)', 'Runs without HTTPS, so browsers call it not secure'],
  viewport: ['Fits a phone screen', 'Shows a shrunken desktop page on phones'],
  title: ['Has a page title for Google', 'No page title for Google'],
  description: ['Has a description for search results', 'No description for search results'],
  year: ['Year in the footer: {year}', 'Latest year on the site: {year}'],
}
const PACE: Record<Rating, string> = { good: 'Fast', needs: 'Average', poor: 'Slow' }
const SORRY: Record<string, string> = {
  address: 'That doesn’t look like a web address. Try something like yourshop.com.',
  busy: 'A lot of checks are running right now. Please try again in a few minutes.',
  blocked: 'We couldn’t run the check from this browser. Please try another one.',
}
const RUN = 'cm:site-check'
const FILL = 'cm:site-check-fill'
const full = (a: string) => (/^https?:\/\//i.test(a) ? a : 'https://' + a)

async function ask(url: string, part: 'page' | 'speed', signal: AbortSignal) {
  const res = await fetch('/api/web-audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, part }), signal })
  const body = await res.json().catch(() => ({}))
  return res.ok ? body : { error: (body as { error?: string }).error ?? 'failed' }
}

/** The address field in the hero: hands the address to the `SiteCheck` under the hero. */
export function HeroCheck() {
  const { t } = useHomeT()
  const [addr, setAddr] = useState('')
  useEffect(() => {
    const fill = (e: Event) => setAddr((e as CustomEvent<string>).detail)
    window.addEventListener(FILL, fill)
    return () => window.removeEventListener(FILL, fill)
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (addr.trim()) window.dispatchEvent(new CustomEvent(RUN, { detail: addr }))
  }
  return (
    <form className="cm-hcheck" action="/#audit" method="get" onSubmit={submit} noValidate>
      <label htmlFor="cm-hweb">{t('Have a website already?')} <b>{t('Check it free.')}</b></label>
      <span className="f">
        <input id="cm-hweb" name="web" type="text" inputMode="url" autoComplete="url" spellCheck={false} placeholder={t('yourcompany.com')} value={addr} onChange={(e) => setAddr(e.target.value)} maxLength={300} />
        <button type="submit" disabled={!addr.trim()}><span>{t('Check it')}</span><Arrow /></button>
      </span>
    </form>
  )
}

export function SiteCheck({ field = true }: { field?: boolean } = {}) {
  const { t, lang, href } = useHomeT()
  const [addr, setAddr] = useState('')
  const [ran, setRan] = useState('')
  const [page, setPage] = useState<Page>(null)
  const [speed, setSpeed] = useState<Speed>(null)
  const [busy, setBusy] = useState(false)
  const ctrl = useRef<AbortController | null>(null)

  const run = useCallback((raw: string) => {
    const url = raw.trim()
    if (!url) return
    ctrl.current?.abort()
    const c = (ctrl.current = new AbortController())
    setRan(displayAddress(full(url)))
    setPage(null)
    setSpeed(null)
    setBusy(true)
    const failed = () => ({ error: 'failed' })
    const p = ask(url, 'page', c.signal).catch(failed).then((r) => { if (!c.signal.aborted) setPage(r as Page) })
    const s = ask(url, 'speed', c.signal).catch(failed).then((r) => { if (!c.signal.aborted) setSpeed('error' in r ? { report: null } : (r as Speed)) })
    Promise.all([p, s]).then(() => {
      if (c.signal.aborted) return
      setBusy(false)
      const u = new URL(window.location.href)
      u.searchParams.set('web', displayAddress(full(url)))
      u.hash = 'audit'
      window.history.replaceState(window.history.state, '', u)
    })
  }, [])

  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = new URLSearchParams(window.location.search).get('web')
    const start = w && w.length <= 300 ? setTimeout(() => {
      setAddr(w)
      window.dispatchEvent(new CustomEvent(FILL, { detail: w }))
      run(w)
      // the sheet is hidden while the page loads, so the browser's own jump to #audit finds nothing
      if (!field) setTimeout(() => box.current?.scrollIntoView({ block: 'start' }), 80)
    }, 0) : undefined
    const fromHero = (e: Event) => {
      const a = (e as CustomEvent<string>).detail
      setAddr(a)
      run(a)
      // the sheet is shown by this run's render, so it can be scrolled to only after it
      setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    }
    window.addEventListener(RUN, fromHero)
    return () => { clearTimeout(start); ctrl.current?.abort(); window.removeEventListener(RUN, fromHero) }
  }, [run, field])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(addr)
  }
  const stop = page && 'error' in page && SORRY[page.error] ? t(SORRY[page.error]) : undefined
  const checks = page && 'checks' in page ? page.checks : null
  const lab = speed?.report?.lab
  const poor = (checks?.some((c) => !c.ok) ?? false) || (lab ? lab.score < 90 : false)

  const again = () => {
    const f = document.getElementById('cm-hweb') as HTMLInputElement | null
    f?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    f?.focus({ preventScroll: true })
  }

  return (
    <div className={`cm-check${field ? '' : ' bare'}`} id="audit" ref={box} hidden={!field && !ran}>
      <div>
        <h3>{field ? <>{t('Check any website,')} <em>{t('free.')}</em></> : <>{t('Your website,')} <em>{t('checked.')}</em></>}</h3>
        <p>{field ? t('See how fast it loads on a phone and what Google finds on it.') : <>{ran || t('Your site')}: {t('how fast it loads on a phone and what Google finds on it.')} <button type="button" className="cm-link" onClick={again}>{t('Check another site')}</button></>}</p>
      </div>
      {field && <form onSubmit={submit} noValidate>
        <label htmlFor="cm-web" className="cm-vh">{t('Website address')}</label>
        <input id="cm-web" type="text" inputMode="url" autoComplete="url" spellCheck={false} placeholder={t('yourshop.com')} value={addr} onChange={(e) => setAddr(e.target.value)} maxLength={300} />
        <button className="cm-pill plain sm" type="submit" disabled={busy || !addr.trim()}><span>{t(busy ? 'Checking' : 'Check it')}</span><Arrow /></button>
      </form>}
      <div className="cm-found" aria-live="polite">
        {stop && <p>{stop}</p>}
        {ran && !stop && (
          <>
            <div className="n">
              {lab ? (
                <><b>{lab.score}<small>/100</small></b><span>{t(`${PACE[rating('score', lab.score)]} on a phone`)}</span><span>{t('Main content in {s}, layout shift {c}').replace('{s}', seconds(lab.lcp, lang === 'cs' ? 'cs' : 'en')).replace('{c}', clsText(lab.cls, lang === 'cs' ? 'cs' : 'en'))}</span></>
              ) : speed ? <span>{t('Google couldn’t measure the speed this time. Please try again later.')}</span>
                : <><b className="wait" aria-hidden="true">··<small>/100</small></b><span>{t('Google is measuring the speed. It takes 10 to 40 seconds.')}</span></>}
            </div>
            <ul>
              {!page && <li>{t('Reading')} {ran}</li>}
              {page && 'error' in page && <li className="bad">{t('The home page didn’t load for us.')}</li>}
              {checks?.map((c) => <li key={c.id} className={c.ok ? 'ok' : 'bad'}>{t(SAYS[c.id][c.ok ? 0 : 1]).replace('{year}', String(c.year))}</li>)}
            </ul>
            {(checks || lab) && (
              <div className="next">
                <p>
                  {t(poor ? 'A new site would fix this. We design it first, and you see it next to your old one before you pay anything.' : 'This one is in good shape. If it still feels dated, we can show you a new design next to it.')}
                </p>
                <span className="go">
                  <a className={`cm-pill sm${poor ? '' : ' plain'}`} href={LINKS.contact} data-talk="site" data-via="audit" data-message={(lab ? t('My website {site} scored {score}/100 on a phone in your check. I’d like a new one.') : t('My website {site} went through your check. I’d like a new one.')).replace('{site}', ran).replace('{score}', String(lab?.score ?? '')) + ' '}><span>{t('Get a new website')}</span><Arrow /></a>
                  <a className="cm-link" href={href(LINKS.renewal)}>{t('See an old site redone')}</a>
                </span>
              </div>
            )}
          </>
        )}
      </div>
      <p className="cm-fine">{t('Speed is measured by Google PageSpeed Insights (Lighthouse, phone profile). We don’t store the results.')}</p>
    </div>
  )
}
