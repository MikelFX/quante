'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Script from 'next/script'
import { usePublicPathname } from '@/components/usePublicPathname'
import { useToolLang } from '@/components/useToolLang'
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_KEY,
  CONSENT_OPEN_EVENT,
  consentCopy,
  consentValue,
  parseConsent,
  pixelAllowed,
  pixelBootstrap,
} from '@/lib/marketing-pixel'

/**
 * Consent panel + the ChatGPT Ads pixel (lib/marketing-pixel.ts). Mounted once in the root layout so it
 * survives client navigation (next/script with an id runs once per page load). On assetradigital.agency,
 * previews and localhost it renders nothing; on quantecode.com it asks once, and the pixel loads only
 * after „Allow marketing“. Withdrawing consent tells the SDK at once and it is not loaded again.
 *
 * A slim bar along the bottom edge: one line of words and the two answers (owner 2026-12-23: the
 * corner panel of 2026-12-09 lay over the third answer on /start at 1280 × 800). While it is open it
 * publishes its height as `--cc-h` on <html>, so a page can keep its last line clear of it. On phones
 * the one-row strip with the short question. Styles: `.q-cc` in app/globals.css. Both choices are
 * the same size and weight (no dark pattern).
 */

const CHANGED = CONSENT_CHANGED_EVENT
const noop = () => () => {}
const useHost = () => useSyncExternalStore(noop, () => location.hostname, () => '')

function subscribeConsent(cb: () => void) {
  window.addEventListener(CHANGED, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(CHANGED, cb)
    window.removeEventListener('storage', cb)
  }
}
function readConsentRaw(): string | null {
  try { return localStorage.getItem(CONSENT_KEY) } catch { return null }
}

// The page's language as LANG_SCRIPT set it before paint (Quante pages: cs / en / de / ru by the
// visitor's choice, lib/site-lang.ts); null on the server.
const noSub = () => () => {}
function useHtmlLang(): 'cs' | 'en' | 'de' | 'ru' | null {
  return useSyncExternalStore(noSub, () => {
    const l = document.documentElement.lang.slice(0, 2)
    return l === 'cs' || l === 'en' || l === 'de' || l === 'ru' ? l : null
  }, () => null)
}

export function MarketingConsent() {
  const pathname = usePublicPathname() ?? '/'
  const toolLang = useToolLang(pathname)
  const htmlLang = useHtmlLang()
  const host = useHost()
  const raw = useSyncExternalStore(subscribeConsent, readConsentRaw, () => null)
  const stored = parseConsent(raw)
  const [reopened, setReopened] = useState(false)
  // Re-open from the footer link („Nastavení cookies“ / „Cookie settings“).
  useEffect(() => {
    const reopen = () => setReopened(true)
    window.addEventListener(CONSENT_OPEN_EVENT, reopen)
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen)
  }, [])

  const allowed = pixelAllowed(host, pathname)
  const shown = allowed && (reopened || !stored)
  const barRef = useRef<HTMLDivElement>(null)
  // The bar's height (0 when closed) for pages that keep their last line clear of it.
  useEffect(() => {
    const root = document.documentElement
    const el = barRef.current
    if (!shown || !el) { root.style.setProperty('--cc-h', '0px'); return }
    const set = () => root.style.setProperty('--cc-h', `${Math.ceil(el.getBoundingClientRect().height) + 12}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => { ro.disconnect(); root.style.setProperty('--cc-h', '0px') }
  }, [shown])

  if (!allowed) return null

  function choose(value: boolean) {
    try { localStorage.setItem(CONSENT_KEY, consentValue(value)) } catch {}
    const w = window as unknown as { oaiq?: (...a: unknown[]) => void }
    if (!value && w.oaiq) w.oaiq('consent', false)
    setReopened(false)
    window.dispatchEvent(new Event(CHANGED))
  }

  const open = shown
  const t = consentCopy(pathname, toolLang ?? htmlLang)
  return (
    <>
      {stored?.marketing && (
        <Script id="oai-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: pixelBootstrap() }} />
      )}
      {open && (
        <div role="dialog" aria-label={t.label} className="q-cc" ref={barRef}>
          <p className="q-cc-text">
            <span className="q-cc-long">{t.line}</span>
            {/* phones: one row (owner 2026-12-11) — the question is the link to the whole text */}
            <a className="q-cc-short" href="/cookies">{t.short}</a>{' '}
            <a className="q-cc-long" href="/cookies">{t.more}</a>
          </p>
          <div className="q-cc-btns">
            <button type="button" onClick={() => choose(false)} className="q-cc-btn">{t.reject}</button>
            <button type="button" onClick={() => choose(true)} className="q-cc-btn q-cc-yes" aria-label={t.accept}>
              <span className="q-cc-long">{t.accept}</span><span className="q-cc-short" aria-hidden="true">{t.acceptShort}</span>
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/** Footer link that opens the consent bar again (rendered only where the bar exists). */
export function ConsentSettingsLink({ className, label }: { className?: string; label?: string }) {
  const pathname = usePublicPathname() ?? '/'
  const host = useHost()
  if (!pixelAllowed(host, pathname)) return null
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
      style={{ background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left', textDecoration: 'underline', textUnderlineOffset: 3 }}
    >
      {label ?? consentCopy(pathname).settings}
    </button>
  )
}
