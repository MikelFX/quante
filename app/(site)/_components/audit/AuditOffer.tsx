'use client'

// „Audit zdarma + ukázka“ (owner, 2026-12-01): shortly after a visitor arrives on assetradigital.agency
// or a Quante page on quantecode.com, a glass card glides in at the bottom-left: „Zašlete nám svůj web
// nebo e-shop a my vám obratem pošleme, jak by mohl vypadat lépe.“ Address + e-mail + consent →
// POST /api/audit. Rules and copy: lib/assetra/audit.ts. Styles: app/(site)/audit-offer.css (.ad .au-*).
//
// Calm by design:
//   - every screen: only a slim pill appears by itself (owner 2026-12-10: the open card covered the
//     page on a computer); a click opens the card (a bottom sheet on phones);
//   - Esc / tapping outside on a phone folds it back into the pill; × hides it for good (localStorage);
//   - after a request was sent it never opens by itself again;
//   - on quantecode.com it waits until the cookie bar was answered, so the two never stack;
//   - #audit in the address (or the AUDIT_OPEN_EVENT) opens it anywhere, even after ×;
//   - transform / opacity only; no loops; motion off / reduced motion = no movement.

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { usePathname } from 'next/navigation'
import { Button } from '@ad/ui'
import {
  AUDIT_COPY,
  AUDIT_DELAY_MS,
  AUDIT_HASH,
  AUDIT_OPEN_EVENT,
  AUDIT_SEEN_KEY,
  auditAutoOpen,
  auditLang,
} from '@/lib/assetra/audit'
import { appHref, isQuantePath, siteHref } from '@/lib/domains'
import { CONSENT_CHANGED_EVENT, CONSENT_KEY, parseConsent, pixelAllowed } from '@/lib/marketing-pixel'

type View = 'hidden' | 'teaser' | 'open'
type Send = '' | 'sending' | 'done' | 'error'

const PHONE = '(max-width: 720px)'

function readSeen(): string | null {
  try { return localStorage.getItem(AUDIT_SEEN_KEY) } catch { return null }
}
function writeSeen(v: 'closed' | 'sent') {
  try { localStorage.setItem(AUDIT_SEEN_KEY, v) } catch {}
}
/** On quantecode.com the cookie bar asks first; true while it is still waiting for an answer. */
function consentPending(pathname: string): boolean {
  if (!pixelAllowed(location.hostname, pathname)) return false
  try { return !parseConsent(localStorage.getItem(CONSENT_KEY)) } catch { return false }
}

export function AuditOffer() {
  const pathname = usePathname() ?? '/'
  const lang = auditLang(pathname)
  const t = AUDIT_COPY[lang]
  const quante = isQuantePath(pathname)
  // The Qgent assistant's button sits at the bottom-right of the website pages (not on Quante's).
  const withFab = !quante

  const [view, setView] = useState<View>('hidden')
  const [phone, setPhone] = useState(false)
  const [url, setUrl] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [company, setCompany] = useState('') // honeypot — people never see or fill it
  const [send, setSend] = useState<Send>('')
  const [error, setError] = useState('')
  const [bad, setBad] = useState<'' | 'url' | 'email' | 'consent'>('')
  // Phones: while a field has focus the sheet goes compact (title only) and rides on the keyboard.
  const [typing, setTyping] = useState(false)
  const [kb, setKb] = useState({ bottom: 0, height: 0 })
  const cardRef = useRef<HTMLElement>(null)
  const openedAt = useRef(0)
  const urlRef = useRef<HTMLInputElement>(null)
  const pillRef = useRef<HTMLButtonElement>(null)
  const ids = useId()

  // Track the phone breakpoint (the sheet vs. the card).
  useEffect(() => {
    const mq = window.matchMedia(PHONE)
    const on = () => setPhone(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const openNow = useCallback((focus: boolean) => {
    if (!openedAt.current) openedAt.current = Date.now()
    setView('open')
    // On phones the keyboard would cover the sheet before it is even read: the visitor taps a field.
    if (focus && !window.matchMedia(PHONE).matches) {
      // After the card has started moving, so the caret does not jump while it slides.
      window.setTimeout(() => urlRef.current?.focus({ preventScroll: true }), 260)
    }
  }, [])

  // First appearance: after AUDIT_DELAY_MS and an idle moment, not on legal pages, not after × or a
  // sent request, and on quantecode.com only once the cookie bar has its answer.
  useEffect(() => {
    if (readSeen() || !auditAutoOpen(pathname)) return
    let timer = 0
    let idle = 0
    let done = false
    const show = () => {
      if (done || readSeen()) return
      done = true
      // Owner 2026-12-10: on a computer too only the slim pill appears by itself — the open card
      // covered the module cards, the first goal and the first pack. The card opens on a click.
      setView((v) => (v === 'hidden' ? 'teaser' : v))
    }
    const schedule = (ms: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
        if (ric) idle = ric(show, { timeout: 1500 })
        else show()
      }, ms)
    }
    const onConsent = () => { if (!consentPending(pathname)) schedule(1200) }
    if (consentPending(pathname)) window.addEventListener(CONSENT_CHANGED_EVENT, onConsent)
    else schedule(AUDIT_DELAY_MS)
    return () => {
      done = true
      window.clearTimeout(timer)
      const cic = (window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback
      if (idle && cic) cic(idle)
      window.removeEventListener(CONSENT_CHANGED_EVENT, onConsent)
    }
    // Only on the first page of a visit: client navigation keeps this component mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // #audit in the address or the window event opens it anywhere, even after ×.
  useEffect(() => {
    const fromHash = () => { if (location.hash === AUDIT_HASH) openNow(true) }
    const fromEvent = () => openNow(true)
    fromHash()
    window.addEventListener('hashchange', fromHash)
    window.addEventListener(AUDIT_OPEN_EVENT, fromEvent)
    return () => {
      window.removeEventListener('hashchange', fromHash)
      window.removeEventListener(AUDIT_OPEN_EVENT, fromEvent)
    }
  }, [openNow])

  const fold = useCallback(() => {
    setView((v) => (v === 'open' ? 'teaser' : v))
    window.setTimeout(() => pillRef.current?.focus({ preventScroll: true }), 50)
  }, [])

  const dismiss = useCallback(() => {
    setView('hidden')
    if (send !== 'done') writeSeen('closed')
    if (location.hash === AUDIT_HASH) history.replaceState(null, '', location.pathname + location.search)
  }, [send])

  // Esc folds the open card back into the pill.
  useEffect(() => {
    if (view !== 'open') return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fold() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, fold])

  // The phone sheet is modal: the page behind does not scroll while it is open.
  useEffect(() => {
    if (!(phone && view === 'open')) return
    const html = document.documentElement
    const prev = html.style.overflow
    html.style.overflow = 'hidden'
    return () => { html.style.overflow = prev }
  }, [phone, view])

  // The on-screen keyboard shrinks only the visual viewport (Android Chrome, iOS Safari): keep the
  // sheet's bottom on the keyboard's top edge and its height inside what is still visible.
  useEffect(() => {
    if (!(phone && view === 'open')) return
    const vv = window.visualViewport
    if (!vv) return
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const bottom = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
        setKb({ bottom, height: Math.round(vv.height) })
      })
    }
    on()
    vv.addEventListener('resize', on)
    vv.addEventListener('scroll', on)
    return () => { cancelAnimationFrame(raf); vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on) }
  }, [phone, view])

  const onFormFocus = (e: React.FocusEvent<HTMLFormElement>) => {
    if (!phone) return
    const el = e.target as HTMLElement
    if (el.tagName !== 'INPUT' || (el as HTMLInputElement).type === 'checkbox') return
    setTyping(true)
    // Once the keyboard is up and the sheet has gone compact, bring the field into view.
    window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 320)
  }
  const onFormBlur = (e: React.FocusEvent<HTMLFormElement>) => {
    const next = e.relatedTarget as HTMLElement | null
    if (next && next.tagName === 'INPUT' && (next as HTMLInputElement).type !== 'checkbox' && e.currentTarget.contains(next)) return
    setTyping(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (send === 'sending' || send === 'done') return
    setError('')
    setBad('')
    if (url.trim().length < 4) { setBad('url'); setError(t.errUrl); setSend('error'); urlRef.current?.focus(); return }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setBad('email'); setError(t.errEmail); setSend('error'); return }
    if (!consent) { setBad('consent'); setError(t.errConsent); setSend('error'); return }
    setSend('sending')
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url, email, consent, company, lang,
          page: location.pathname,
          ms: Date.now() - (openedAt.current || Date.now()),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: 'url' | 'email' | 'consent' }
      if (!res.ok) {
        setBad(data.field ?? '')
        throw new Error(data.error || t.errFail)
      }
      setSend('done')
      writeSeen('sent')
    } catch (err) {
      setSend('error')
      setError(err instanceof Error ? err.message : t.errFail)
    }
  }

  const privacyHref = lang === 'en' ? appHref('/privacy') : siteHref('/ochrana-osobnich-udaju')
  const titleId = `${ids}-t`
  const errId = `${ids}-e`
  const done = send === 'done'

  return (
    <div
      className={`au${quante ? ' ad-q' : ''}`}
      data-view={view}
      data-fab={withFab ? 'true' : 'false'}
      data-done={done ? 'true' : 'false'}
      data-typing={phone && typing && view === 'open' ? 'true' : 'false'}
    >
      {/* Folded state: one slim pill. On phones this is all that appears by itself. */}
      <div className="au-pill" inert={view !== 'teaser'}>
        <button ref={pillRef} type="button" className="au-pill-go" onClick={() => openNow(true)} aria-label={t.open}>
          <span className="au-px" aria-hidden="true" />
          <span className="au-pill-t">
            <b>{t.teaser}</b>
            <span>{t.teaserSub}</span>
          </span>
          <svg className="au-pill-ar" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 10l4-4 4 4" /></svg>
        </button>
        <button type="button" className="au-x au-pill-x" onClick={dismiss} aria-label={t.close}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>

      {/* Phones: the page behind dims while the sheet is open; a tap folds it back. */}
      <div className="au-scrim" aria-hidden="true" onClick={fold} />

      <section
        ref={cardRef}
        style={phone && view === 'open' && kb.height ? ({ ['--au-kb' as string]: `${kb.bottom}px`, ['--au-vvh' as string]: `${kb.height}px` } as React.CSSProperties) : undefined}
        className="au-card"
        role="dialog"
        aria-modal={phone && view === 'open' ? true : undefined}
        aria-labelledby={titleId}
        inert={view !== 'open'}
      >
        <span className="au-glow" aria-hidden="true" />
        <span className="au-grab" aria-hidden="true" />
        <header className="au-head">
          <span className="au-px" aria-hidden="true" />
          <span className="au-k">{t.kicker}</span>
          <button type="button" className="au-x au-min" onClick={fold} aria-label={t.fold} title={t.fold}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7l4 4 4-4" /></svg>
          </button>
          <button type="button" className="au-x" onClick={dismiss} aria-label={t.close}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
          </button>
        </header>

        {!done ? (
          <div className="au-body" key="form">
            <h2 className="au-h" id={titleId}>{t.title}</h2>
            <p className="au-lead">{t.lead}</p>
            <ol className="au-steps" aria-label={t.region}>
              {t.steps.map((s, i) => (
                <li key={s} style={{ ['--i' as string]: i }}>
                  <b>{String(i + 1).padStart(2, '0')}</b>
                  <span>{s}</span>
                </li>
              ))}
            </ol>

            <form className="au-form" onSubmit={submit} onFocus={onFormFocus} onBlur={onFormBlur} noValidate>
              <label className="au-f" data-bad={bad === 'url' ? 'true' : undefined}>
                <span>{t.url}</span>
                <span className="au-in">
                  <i aria-hidden="true">https://</i>
                  <input
                    ref={urlRef}
                    type="text"
                    inputMode="url"
                    name="url"
                    autoComplete="url"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={t.urlPh}
                    maxLength={500}
                    required
                    aria-invalid={bad === 'url' || undefined}
                    aria-describedby={bad === 'url' ? errId : undefined}
                    value={url}
                    onChange={(e) => setUrl(e.target.value.replace(/^\s*https?:\/\//i, ''))}
                    onFocus={() => { if (!openedAt.current) openedAt.current = Date.now() }}
                  />
                </span>
              </label>
              <label className="au-f" data-bad={bad === 'email' ? 'true' : undefined}>
                <span>{t.email}</span>
                <span className="au-in">
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder={t.emailPh}
                    maxLength={254}
                    required
                    aria-invalid={bad === 'email' || undefined}
                    aria-describedby={bad === 'email' ? errId : undefined}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </span>
              </label>
              <label className="au-c" data-bad={bad === 'consent' ? 'true' : undefined}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  aria-invalid={bad === 'consent' || undefined}
                />
                <span className="au-box" aria-hidden="true">
                  <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
                </span>
                <span className="au-ct">
                  {t.consent}{' '}
                  <a href={privacyHref} target="_blank" rel="noopener">{t.privacy}</a>
                </span>
              </label>
              <div className="hpot" aria-hidden="true">
                <label>Company<input type="text" name="company" tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
              </div>
              <Button type="submit" variant="pri" arrow magnetic={false} disabled={send === 'sending'} className="au-go">
                {send === 'sending' ? t.sending : t.send}
              </Button>
              <div aria-live="polite" className="au-live">
                {send === 'error' && error
                  ? <p className="au-err" id={errId} role="alert">{error}</p>
                  : <p className="au-free">{t.free}</p>}
              </div>
            </form>
          </div>
        ) : (
          <div className="au-body au-done" key="done" aria-live="polite">
            <span className="au-check" aria-hidden="true">
              {CHECK.map(([x, y], i) => <i key={i} style={{ ['--x' as string]: x, ['--y' as string]: y, ['--i' as string]: i }} />)}
            </span>
            <h2 className="au-h" id={titleId}>{t.doneTitle}</h2>
            <p className="au-lead">{t.done(email.trim())}</p>
            <Button variant="gl" magnetic={false} onClick={dismiss} className="au-go">{t.close}</Button>
          </div>
        )}
      </section>
    </div>
  )
}

/** A check mark on the brand's pixel grid (7 × 7, same cell as the Pixel logo), drawn cell by cell. */
const CHECK: Array<[number, number]> = [[0, 3], [1, 4], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1]]
