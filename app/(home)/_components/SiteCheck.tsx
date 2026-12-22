'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { displayAddress, type AuditCheck } from '@/lib/assetra/web-audit'
import { clsText, rating, seconds, type MobileReport, type Rating } from '@/lib/mobile-speed'
import { LINKS } from '@/content/home-links'
import { Arrow } from '@/components/cream/bits'

// The free check of any website (owner 2026-12-21, moved here with the new homepage): the page facts
// come back in a second or two, Google's phone score in 10–40 s, both from POST /api/web-audit.
// `/?web=<address>#audit` fills the field and runs it by itself: the link a written offer carries.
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
const full = (a: string) => (/^https?:\/\//i.test(a) ? a : 'https://' + a)

async function ask(url: string, part: 'page' | 'speed', signal: AbortSignal) {
  const res = await fetch('/api/web-audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, part }), signal })
  const body = await res.json().catch(() => ({}))
  return res.ok ? body : { error: (body as { error?: string }).error ?? 'failed' }
}

export function SiteCheck() {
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

  useEffect(() => {
    const w = new URLSearchParams(window.location.search).get('web')
    const start = w && w.length <= 300 ? setTimeout(() => { setAddr(w); run(w) }, 0) : undefined
    return () => { clearTimeout(start); ctrl.current?.abort() }
  }, [run])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(addr)
  }
  const stop = page && 'error' in page ? SORRY[page.error] : undefined
  const checks = page && 'checks' in page ? page.checks : null
  const lab = speed?.report?.lab
  const poor = (checks?.some((c) => !c.ok) ?? false) || (lab ? lab.score < 90 : false)

  return (
    <div className="cm-check" id="audit">
      <div>
        <h3>Check any website, <em>free.</em></h3>
        <p>See how fast it loads on a phone and what Google finds on it.</p>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="cm-web" className="cm-vh">Website address</label>
        <input id="cm-web" type="text" inputMode="url" autoComplete="url" spellCheck={false} placeholder="yourshop.com" value={addr} onChange={(e) => setAddr(e.target.value)} maxLength={300} />
        <button className="cm-pill plain sm" type="submit" disabled={busy || !addr.trim()}><span>{busy ? 'Checking' : 'Check it'}</span><Arrow /></button>
      </form>
      <div className="cm-found" aria-live="polite">
        {stop && <p>{stop}</p>}
        {ran && !stop && (
          <>
            <div className="n">
              {lab ? (
                <><b>{lab.score}<small>/100</small></b><span>{PACE[rating('score', lab.score)]} on a phone</span><span>Main content in {seconds(lab.lcp, 'en')}, layout shift {clsText(lab.cls, 'en')}</span></>
              ) : speed ? <span>Google couldn’t measure the speed this time. Please try again later.</span>
                : <><b className="wait" aria-hidden="true">··<small>/100</small></b><span>Google is measuring the speed. It takes 10 to 40 seconds.</span></>}
            </div>
            <ul>
              {!page && <li>Reading {ran}</li>}
              {page && 'error' in page && <li className="bad">The home page didn’t load for us.</li>}
              {checks?.map((c) => <li key={c.id} className={c.ok ? 'ok' : 'bad'}>{SAYS[c.id][c.ok ? 0 : 1].replace('{year}', String(c.year))}</li>)}
            </ul>
            {(checks || lab) && (
              <p className="next">
                {poor ? 'A new site would fix this. You see the design before you pay anything.' : 'This one is in good shape.'}{' '}
                <a className="cm-link" href={LINKS.contact} data-talk="site" data-via="audit" data-message={`My website ${ran} ${lab ? `scored ${lab.score}/100 on a phone in your check` : 'went through your check'}. I’d like a new one. `}>Ask about a new site</a>
              </p>
            )}
          </>
        )}
      </div>
      <p className="cm-fine">Speed is measured by Google PageSpeed Insights (Lighthouse, phone profile). We don’t store the results.</p>
    </div>
  )
}
