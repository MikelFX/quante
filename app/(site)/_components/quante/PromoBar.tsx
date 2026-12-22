'use client'

import { useEffect, useState } from 'react'
import type { Locale } from '@/content/assetra/modules'
import { quanteApp } from '@/content/assetra/modules'
import { CREDIT_PROMO } from '@/lib/credit-packs'
import { FOUNDERS_STRIP, stripKind, stripSeats, type StripKind, type StripSeats } from '@/lib/quante-strip'
import { FOUNDER_COPY } from '@/lib/founders/copy'
import { appHref } from '@/lib/domains'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { uiCopy } from './ui-copy'

const KEY: Record<Exclude<StripKind, null>, string> = {
  promo: `q:promo-bar:${CREDIT_PROMO.id}`,
  founders: `q:promo-bar:${FOUNDERS_STRIP.id}`,
}

/** The strip above the Quante header (quantecode.com, /qads): the holiday offer while it really runs,
 *  then the founders' program through January (lib/quante-strip.ts) — its seats read live from
 *  GET /api/founders, never typed; nothing shows while the program is not set up or full. × hides
 *  the strip for this visit (sessionStorage), it comes back next visit. */
export function PromoBar({ locale = 'cs', initial }: { locale?: Locale; initial: boolean }) {
  const [kind, setKind] = useState<StripKind>(initial ? 'promo' : null)
  const [seats, setSeats] = useState<StripSeats | null>(null)
  const t = uiCopy(locale)
  const fc = FOUNDER_COPY[locale]

  useEffect(() => {
    const ctl = new AbortController()
    let asked = false
    const check = () => {
      const k = stripKind()
      let hidden = false
      try { hidden = !!k && sessionStorage.getItem(KEY[k]) === '1' } catch { /* private mode */ }
      setKind(hidden ? null : k)
      if (k === 'founders' && !hidden && !asked) {
        asked = true
        fetch('/api/founders', { signal: ctl.signal, headers: { Accept: 'application/json' } })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => setSeats(stripSeats(j)))
          .catch(() => {})
      }
    }
    check()
    const id = window.setInterval(check, 60000)
    return () => { window.clearInterval(id); ctl.abort() }
  }, [])

  const close = (k: Exclude<StripKind, null>) => {
    try { sessionStorage.setItem(KEY[k], '1') } catch { /* private mode */ }
    setKind(null)
  }

  if (kind === 'promo') {
    return (
      <aside className="pz-bar" aria-label={t.promoName}>
        <div className="pz-bar-in">
          <span className="pz-px" aria-hidden />
          <b className="pz-bar-tag">{t.promoTag(CREDIT_PROMO.percent)}</b>
          <span className="pz-bar-txt">
            <span className="pz-bar-long">{t.promoName}: {t.promoBar(CREDIT_PROMO.percent)} </span>
            <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale={locale} className="pz-count" />
          </span>
          <a className="pz-bar-cta" href={quanteApp.billing}>{t.promoCta} →</a>
          <button type="button" className="pz-bar-x" aria-label={t.promoClose} onClick={() => close('promo')}>×</button>
        </div>
      </aside>
    )
  }
  if (kind === 'founders' && seats) {
    const href = `${appHref('/founders')}${locale === 'cs' ? '' : `?lang=${locale}`}`
    return (
      <aside className="pz-bar" data-kind="founders" aria-label={fc.stripTag}>
        <div className="pz-bar-in">
          <span className="pz-px" aria-hidden />
          <b className="pz-bar-tag">{fc.stripTag}</b>
          <span className="pz-bar-txt">
            <span className="pz-bar-long">{fc.strip(seats.seats, seats.perkMonths)} </span>
            <span className="pz-count">{fc.left(seats.left, seats.seats)}</span>
          </span>
          <a className="pz-bar-cta" href={href}>{fc.cta} →</a>
          <button type="button" className="pz-bar-x" aria-label={fc.stripClose} onClick={() => close('founders')}>×</button>
        </div>
      </aside>
    )
  }
  return null
}
