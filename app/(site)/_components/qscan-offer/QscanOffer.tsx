'use client'

// „Qscan zdarma“ on the Quante pages (owner 2026-12-16, in place of the free-audit panel): one slim
// glass bar at the bottom-left with an address field and „Skenovat zdarma“. Typing opens a short
// note above it (what Qscan does + the rights box Qscan needs); sending hands the address to /qscan,
// which starts the scan by itself — after sign-in when the visitor is signed out.
// Rules + copy: lib/quante/qscan-offer.ts. Styles: app/(site)/qscan-offer.css (.ad.hr .qso*).
//
// Calm by design:
//   - only on the Quante pages; the AssetraDigital website has no floating offer (only Qgent's button);
//   - it glides in once the visitor has scrolled past most of the first screen (the hero has its own
//     address field) and, on quantecode.com, only after the cookie panel has its answer;
//   - Esc / a click elsewhere folds the note; × hides it for good (localStorage);
//   - transform / opacity only; motion off / reduced motion = no movement.

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { usePublicPathname } from '@/components/usePublicPathname'
import {
  OFFER_COPY,
  QSCAN_GO_KEY,
  QSCAN_GO_SIGNIN_KEY,
  QSCAN_OFFER_DELAY_MS,
  QSCAN_OFFER_SCROLL,
  QSCAN_OFFER_SEEN_KEY,
  encodeGo,
  offerLang,
  offerUrl,
} from '@/lib/quante/qscan-offer'
import { appHref, hostKind, isQuantePath } from '@/lib/domains'
import { CONSENT_CHANGED_EVENT, CONSENT_KEY, parseConsent, pixelAllowed } from '@/lib/marketing-pixel'

type View = 'hidden' | 'bar' | 'open'

const PHONE = '(max-width: 720px)'

function closedForGood(): boolean {
  try { return localStorage.getItem(QSCAN_OFFER_SEEN_KEY) === 'closed' } catch { return false }
}
/** On quantecode.com the cookie panel asks first; true while it still waits for an answer. */
function consentPending(pathname: string): boolean {
  if (!pixelAllowed(location.hostname, pathname)) return false
  try { return !parseConsent(localStorage.getItem(CONSENT_KEY)) } catch { return false }
}

export function QscanOffer() {
  const pathname = usePublicPathname() ?? '/'
  // quantecode.com/ is the Quante overview, rewritten from /quante: the browser's path is '/', which on
  // the website host is the AssetraDigital homepage — so the host decides (known only in the browser).
  const [appRoot, setAppRoot] = useState(false)
  // Rendered only after mount (2026-12-22): the overview is pre-rendered at /l/<lang>/quante, which reads
  // as /quante there and as / in the browser — deciding during render drew the bar on the server and
  // nothing on the client, React threw #418 and reset <html lang> to „en“ on quantecode.com/. The bar is
  // hidden until the visitor scrolls anyway, so nothing is lost.
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setAppRoot(hostKind(location.hostname) === 'app'); setMounted(true) }, [])
  const quante = isQuantePath(pathname) || (pathname === '/' && appRoot)
  return mounted && quante ? <Offer pathname={pathname} /> : null
}

const noSub = () => () => {}

function Offer({ pathname }: { pathname: string }) {
  // the page's <html lang>, set before paint from ?lang= / the q_lang cookie (lib/lang-script.ts)
  const lang = useSyncExternalStore(noSub, () => offerLang(document.documentElement.lang), () => offerLang(null))
  const t = OFFER_COPY[lang]
  const [view, setView] = useState<View>('hidden')
  const [url, setUrl] = useState('')
  const [rights, setRights] = useState(false)
  const [bad, setBad] = useState<'' | 'url' | 'rights'>('')
  const [going, setGoing] = useState(false)
  const [kb, setKb] = useState(0)
  const rootRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ids = useId()

  // First appearance: past most of the first screen, not sooner than the delay, after the cookie answer.
  useEffect(() => {
    if (closedForGood()) return
    const born = Date.now()
    let timer = 0
    let done = false
    const show = () => {
      if (done || closedForGood()) return
      done = true
      cleanup()
      setView((v) => (v === 'hidden' ? 'bar' : v))
    }
    const check = () => {
      if (done || consentPending(pathname)) return
      if (window.scrollY < window.innerHeight * QSCAN_OFFER_SCROLL) return
      window.clearTimeout(timer)
      timer = window.setTimeout(show, Math.max(0, QSCAN_OFFER_DELAY_MS - (Date.now() - born)))
    }
    function cleanup() {
      window.removeEventListener('scroll', check)
      window.removeEventListener(CONSENT_CHANGED_EVENT, check)
    }
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener(CONSENT_CHANGED_EVENT, check)
    check()
    return () => { done = true; window.clearTimeout(timer); cleanup() }
    // Once per visit: client navigation keeps the layout (and this component) mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // One floating field at a time: the bar steps aside while a page form of its own kind is on screen
  // (the „Změřte svůj obchod zdarma“ form under the sample stores' scores, #zmerit-obchod).
  const [aside, setAside] = useState(false)
  useEffect(() => {
    const own = document.querySelectorAll('[data-qso-aside]')
    if (!own.length || typeof IntersectionObserver === 'undefined') return
    const seen = new Set<Element>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target) }
      setAside(seen.size > 0)
    })
    own.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [pathname])

  const fold = useCallback(() => setView((v) => (v === 'open' ? 'bar' : v)), [])
  const dismiss = () => {
    setView('hidden')
    try { localStorage.setItem(QSCAN_OFFER_SEEN_KEY, 'closed') } catch {}
  }

  // Esc and a click elsewhere fold the note back into the bar.
  useEffect(() => {
    if (view !== 'open') return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fold() }
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) fold() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown) }
  }, [view, fold])

  // Phones: the on-screen keyboard shrinks only the visual viewport — ride on its top edge.
  useEffect(() => {
    if (view !== 'open' || !window.matchMedia(PHONE).matches) { setKb(0); return }
    const vv = window.visualViewport
    if (!vv) return
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))))
    }
    on()
    vv.addEventListener('resize', on)
    vv.addEventListener('scroll', on)
    return () => { cancelAnimationFrame(raf); vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on) }
  }, [view])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (going) return
    const u = offerUrl(url)
    if (!u) { setBad('url'); setView('open'); inputRef.current?.focus(); return }
    if (!rights) { setBad('rights'); setView('open'); return }
    setBad('')
    setGoing(true)
    // The scan itself starts on /qscan (after sign-in if needed) from this hand-off, never from the address.
    try {
      sessionStorage.setItem(QSCAN_GO_KEY, encodeGo(u, Date.now()))
      sessionStorage.removeItem(QSCAN_GO_SIGNIN_KEY)
    } catch {}
    window.location.href = appHref(`/qscan?url=${encodeURIComponent(u)}`)
  }

  const errId = `${ids}-e`
  const error = bad === 'url' ? t.errUrl : bad === 'rights' ? t.errRights : ''

  return (
    <form
      ref={rootRef}
      className="ad-q qso"
      data-view={view === 'bar' && aside ? 'hidden' : view}
      role="region"
      aria-label={t.region}
      inert={view === 'hidden' || (view === 'bar' && aside)}
      onSubmit={submit}
      noValidate
      style={kb ? ({ ['--qso-kb' as string]: `${kb}px` } as React.CSSProperties) : undefined}
    >
      {/* the note above the bar: what Qscan does and the rights box it needs */}
      <div className="qso-more" inert={view !== 'open'}>
        <div className="qso-head">
          <span className="qso-px" aria-hidden="true" />
          <span className="qso-k">{t.kicker}</span>
          <button type="button" className="qso-x" onClick={fold} aria-label={t.fold} title={t.fold}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7l4 4 4-4" /></svg>
          </button>
        </div>
        <p className="qso-h">{t.title}</p>
        <p className="qso-lead">{t.lead}</p>
        <label className="qso-c" data-bad={bad === 'rights' ? 'true' : undefined}>
          <input type="checkbox" checked={rights} onChange={(e) => { setRights(e.target.checked); if (bad === 'rights') setBad('') }} aria-invalid={bad === 'rights' || undefined} aria-describedby={bad === 'rights' ? errId : undefined} />
          <span className="qso-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg></span>
          <span>{t.rights}</span>
        </label>
        <p className="qso-note" id={errId} role={error ? 'alert' : undefined} data-err={error ? 'true' : undefined}>{error || t.note}</p>
      </div>

      <div className="qso-bar">
        <label className="qso-in" data-bad={bad === 'url' ? 'true' : undefined}>
          <span className="vh">{t.label}</span>
          <i aria-hidden="true">https://</i>
          <input
            ref={inputRef}
            type="text"
            inputMode="url"
            name="url"
            autoComplete="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t.placeholder}
            maxLength={2048}
            aria-invalid={bad === 'url' || undefined}
            aria-describedby={bad === 'url' ? errId : undefined}
            value={url}
            onFocus={() => setView('open')}
            onChange={(e) => { setUrl(e.target.value.replace(/^\s*https?:\/\//i, '')); if (bad === 'url') setBad('') }}
          />
        </label>
        <button type="submit" className="btn pri qso-go" disabled={going}>
          <span className="qso-go-l">{t.go}</span>
          <span className="qso-go-s">{t.goShort}</span>
          <svg className="qso-ar" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
        </button>
        <button type="button" className="qso-x" onClick={dismiss} aria-label={t.close} title={t.close}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
    </form>
  )
}
