'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@ad/ui'
import { useWebT } from '@/content/assetra/i18n/client'
import { displayAddress, type AuditCheck } from '@/lib/assetra/web-audit'
import { rating, seconds, clsText, type MobileReport, type Rating } from '@/lib/mobile-speed'
import { SimilarCta } from '../products/SimilarCta'

/**
 * „Jak je na tom váš současný web?“ (owner 2026-12-21): the free website check on the homepage,
 * right under the „Nový web místo zastaralého“ card. One field; the page facts (lib/assetra/
 * web-audit.ts) come back in a second or two, Google's phone score when it has measured (10–40 s),
 * both from POST /api/web-audit. `/custom?web=<address>#audit` fills the field and runs the check by
 * itself — the link a written offer to a business carries. After a result the address bar holds
 * that link too. „Chci nový web“ fills the contact form with the address and the score (lead
 * source 'audit'); nothing is sent by the check. Styles `.ad.hr .wa*` in hrana.css.
 */

type Page = { url: string; checks: AuditCheck[] } | { error: string } | null
type Speed = { report: MobileReport } | { report: null; reason: string } | null

const OK: Record<AuditCheck['id'], string> = {
  https: 'Zabezpečené připojení (HTTPS)',
  viewport: 'Přizpůsobí se mobilu',
  title: 'Má název stránky pro Google',
  description: 'Má popis pro výsledky vyhledávání',
  year: 'Rok v patičce: {year}',
}
const BAD: Record<AuditCheck['id'], string> = {
  https: 'Běží bez HTTPS, prohlížeč ho označí jako nezabezpečený',
  viewport: 'Na mobilu se zobrazí zmenšený jako na počítači',
  title: 'Chybí název stránky pro Google',
  description: 'Chybí popis pro výsledky vyhledávání',
  year: 'Poslední rok na webu: {year}',
}
const RATING: Record<Rating, string> = { good: 'Rychlý', needs: 'Průměrný', poor: 'Pomalý' }

async function post(url: string, part: 'page' | 'speed', signal: AbortSignal) {
  const res = await fetch('/api/web-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, part }),
    signal,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) return { error: (body as { error?: string }).error ?? 'failed' }
  return body
}

export function WebAudit() {
  const { t, tf, lang } = useWebT()
  const num = lang === 'en' ? 'en' : 'cs'
  const [addr, setAddr] = useState('')
  const [ran, setRan] = useState('')
  const [page, setPage] = useState<Page>(null)
  const [speed, setSpeed] = useState<Speed>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ctrl = useRef<AbortController | null>(null)

  const run = useCallback((raw: string) => {
    const url = raw.trim()
    if (!url) return
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setRan(displayAddress(/^https?:\/\//i.test(url) ? url : 'https://' + url))
    setPage(null)
    setSpeed(null)
    setErr('')
    setBusy(true)
    const p = post(url, 'page', c.signal).then((r) => {
      if (c.signal.aborted) return
      if ('error' in r && (r.error === 'address' || r.error === 'busy' || r.error === 'blocked')) setErr(r.error)
      setPage(r as Page)
    })
    const s = post(url, 'speed', c.signal).then((r) => {
      if (c.signal.aborted) return
      setSpeed(('error' in r ? { report: null, reason: r.error } : r) as Speed)
    })
    Promise.allSettled([p, s]).then(() => {
      if (c.signal.aborted) return
      setBusy(false)
      try {
        const u = new URL(window.location.href)
        u.searchParams.set('web', displayAddress(/^https?:\/\//i.test(url) ? url : 'https://' + url))
        u.hash = 'audit'
        window.history.replaceState(window.history.state, '', u)
      } catch {}
    })
  }, [])

  // A link /custom?web=<address>#audit runs the check on arrival.
  useEffect(() => {
    const w = new URLSearchParams(window.location.search).get('web')
    if (w && w.length <= 300) {
      setAddr(w)
      run(w)
    }
    return () => ctrl.current?.abort()
  }, [run])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(addr)
  }

  const report = speed && speed.report ? speed.report : null
  const checks = page && 'checks' in page ? page.checks : null
  const unreachable = page && 'error' in page && page.error === 'unreachable'
  const issues = checks ? checks.filter((c) => !c.ok).length : 0
  const message = tf('Náš web {addr} má podle vašeho auditu rychlost v mobilu {score}. Chtěli bychom nový. ', {
    addr: ran,
    score: report ? `${report.lab.score}/100` : '–',
  })

  return (
    <div className="w wa" id="audit">
      <div className="wa-card glass spot rv" data-web-audit>
        <div className="wa-head">
          <span className="rw-k">{t('Audit zdarma')}</span>
          <h3>{t('Jak je na tom váš současný web?')}</h3>
          <p>{t('Zadejte adresu a uvidíte, jak rychle se web načítá v mobilu a co na něm vidí Google.')}</p>
        </div>
        <form className="wa-form" onSubmit={submit} noValidate>
          <label className="vh" htmlFor="wa-url">{t('Adresa vašeho webu')}</label>
          <input
            id="wa-url"
            type="text"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            placeholder={t('vasefirma.cz')}
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            maxLength={300}
          />
          <Button type="submit" variant="pri" arrow disabled={busy || !addr.trim()}>
            {busy ? t('Měřím…') : t('Změřit zdarma')}
          </Button>
        </form>

        <div className="wa-out" aria-live="polite" aria-busy={busy}>
          {err === 'address' && <p className="wa-msg">{t('Tohle nevypadá jako adresa veřejného webu. Zkuste třeba vasefirma.cz.')}</p>}
          {(err === 'busy' || err === 'blocked') && <p className="wa-msg">{t('Teď měříme moc webů najednou. Zkuste to prosím za pár minut.')}</p>}
          {!err && ran && (
            <>
              <p className="wa-addr">{ran}</p>
              <div className="wa-grid">
                <div className="wa-score">
                  {report ? (
                    <>
                      <p className="wa-n" data-rating={rating('score', report.lab.score)}><b>{report.lab.score}</b><span>/100</span></p>
                      <p className="wa-l">{t('Rychlost v mobilu')} · {t(RATING[rating('score', report.lab.score)])}</p>
                      <p className="wa-m">
                        {tf('Hlavní obsah za {s}', { s: seconds(report.lab.lcp, num) })} · CLS {clsText(report.lab.cls, num)}
                      </p>
                    </>
                  ) : speed ? (
                    <p className="wa-m">{t('Rychlost teď Google změřit nedokázal. Zkuste to prosím později.')}</p>
                  ) : (
                    <>
                      <p className="wa-n wa-wait" aria-hidden="true"><b>··</b><span>/100</span></p>
                      <p className="wa-m">{t('Google měří rychlost v mobilu, trvá to 10 až 40 sekund.')}</p>
                    </>
                  )}
                </div>
                <ul className="wa-checks">
                  {unreachable && <li className="bad">{t('Úvodní stránku se nepodařilo načíst.')}</li>}
                  {!page && <li className="wait">{t('Čtu úvodní stránku…')}</li>}
                  {checks?.map((c) => (
                    <li key={c.id} className={c.ok ? 'ok' : 'bad'}>
                      {c.year !== undefined ? tf(c.ok ? OK[c.id] : BAD[c.id], { year: c.year }) : t(c.ok ? OK[c.id] : BAD[c.id])}
                    </li>
                  ))}
                </ul>
              </div>
              {(checks || report) && (
                <div className="wa-next">
                  <p>
                    {issues > 0 || (report && report.lab.score < 90)
                      ? t('Tohle na novém webu vyřešíme. Návrh ukážeme zdarma, dřív než cokoliv zaplatíte.')
                      : t('Váš web je na tom dobře. Kdybyste přesto chtěli nový, návrh ukážeme zdarma.')}
                  </p>
                  <SimilarCta need="Firemní web" message={message} label={t('Chci nový web')} via="audit" />
                </div>
              )}
            </>
          )}
        </div>
        <p className="wa-fine">{t('Rychlost měří Google PageSpeed Insights (Lighthouse, profil mobilu). Výsledky neukládáme.')}</p>
      </div>
    </div>
  )
}
