'use client'

import { useEffect, useState } from 'react'
import type { Locale } from '@/content/assetra/modules'
import { quanteApp } from '@/content/assetra/modules'
import { CREDIT_PROMO, isCreditPromoActive } from '@/lib/credit-packs'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { uiCopy } from './ui-copy'

const KEY = `q:promo-bar:${CREDIT_PROMO.id}`

/** The holiday offer strip above the Quante header (quantecode.com). Only while the offer
 *  really runs; × hides it for this visit (sessionStorage), it comes back next visit. */
export function PromoBar({ locale = 'cs', initial }: { locale?: Locale; initial: boolean }) {
  const [on, setOn] = useState(initial)
  const t = uiCopy(locale)

  useEffect(() => {
    const check = () => {
      let hidden = false
      try { hidden = sessionStorage.getItem(KEY) === '1' } catch { /* private mode */ }
      setOn(isCreditPromoActive() && !hidden)
    }
    check()
    const id = window.setInterval(check, 60000)
    return () => window.clearInterval(id)
  }, [])

  if (!on) return null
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
        <button
          type="button"
          className="pz-bar-x"
          aria-label={t.promoClose}
          onClick={() => {
            try { sessionStorage.setItem(KEY, '1') } catch { /* private mode */ }
            setOn(false)
          }}
        >×</button>
      </div>
    </aside>
  )
}
