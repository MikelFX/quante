'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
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
 * A small panel in the bottom-right corner (owner 2026-12-09: the bar across the bottom covered the
 * hero's sign-up button and the free-credits chips, exactly for new visitors); on phones a slim
 * strip with a one-line question. Styles: `.q-cc` in app/globals.css. Both choices are the same
 * size and weight (no dark pattern).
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

  if (!pixelAllowed(host, pathname)) return null

  function choose(value: boolean) {
    try { localStorage.setItem(CONSENT_KEY, consentValue(value)) } catch {}
    const w = window as unknown as { oaiq?: (...a: unknown[]) => void }
    if (!value && w.oaiq) w.oaiq('consent', false)
    setReopened(false)
    window.dispatchEvent(new Event(CHANGED))
  }

  const open = reopened || !stored
  const t = consentCopy(pathname, toolLang ?? htmlLang)
  return (
    <>
      {stored?.marketing && (
        <Script id="oai-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: pixelBootstrap() }} />
      )}
      {open && (
        <div role="dialog" aria-label={t.label} className="q-cc">
          <p className="q-cc-text">
            <span className="q-cc-long">{t.text}</span>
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
