'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePublicPathname } from '@/components/usePublicPathname'
import { domainProvider } from '@/lib/site-config'
import { isSiteRoute } from '@/lib/site-routes'
import { CREDIT_PROMO, isCreditPromoActive } from '@/lib/credit-packs'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { useToolLang } from '@/components/useToolLang'

// While the holiday credit offer runs the bar announces it (own dismiss key, so closing the
// domains news doesn't hide it); afterwards it goes back to the domains news.
const PROMO_KEY = `quante_banner_${CREDIT_PROMO.id}_dismissed`
const DOMAINS_KEY = 'quante_banner_v1_dismissed'
const BANNER_H_PX = 40

const PROMO_WORDS = {
  cs: { credits: 'kreditů navíc', long: 'Vánoční akce na každý balíček kreditů, cena stejná.', buy: 'Koupit' },
  en: { credits: 'extra credits', long: 'Holiday offer on every credit pack, same price.', buy: 'Buy credits' },
  de: { credits: 'Credits extra', long: 'Weihnachtsaktion auf jedes Credit-Paket, gleicher Preis.', buy: 'Kaufen' },
  ru: { credits: 'кредитов', long: 'Новогодняя акция на каждый пакет кредитов, цена та же.', buy: 'Купить' },
} as const

export function AnnouncementBanner() {
  const [visible, setVisible] = useState(false)
  const [promo, setPromo] = useState(false)
  const pathname = usePublicPathname()
  // The tool pages speak the visitor's language (lib/quante-lang.ts); the rest of the app is English.
  const lang = useToolLang(pathname ?? '/') ?? 'en'
  const w = PROMO_WORDS[lang]
  const key = promo ? PROMO_KEY : DOMAINS_KEY

  useEffect(() => {
    const isPromo = isCreditPromoActive()
    setPromo(isPromo)
    if (!localStorage.getItem(isPromo ? PROMO_KEY : DOMAINS_KEY)) setVisible(true)
  }, [])

  // The website pages have their own offer notes; Plnolet is its own service and a supplier's order
  // page is not for our customers. There the bar is not
  // drawn and takes no room, also after a client navigation.
  const here = !isSiteRoute(pathname) && !pathname?.startsWith('/plnolet') && !pathname?.startsWith('/supplier-order')
  useEffect(() => {
    document.documentElement.style.setProperty('--banner-h', visible && here ? `${BANNER_H_PX}px` : '0px')
  }, [visible, here])

  function dismiss() {
    setVisible(false)
    localStorage.setItem(key, '1')
  }

  if (!visible || !here) return null

  return (
    <div role="banner" className="ann">
      {promo ? (
        <>
          <b>+{CREDIT_PROMO.percent} % {w.credits}</b>
          <span className="ann-long">{w.long}</span>
          <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale={lang} className="ann-count" />
          <Link href="/billing">{w.buy}</Link>
        </>
      ) : (
        <>
          {/* The bar has a fixed height (--banner-h): on phones only the short version fits one line. */}
          <span>Connect your own domain<span className="ann-long"> to your store, powered by {domainProvider.name}</span></span>
          <Link href="/dashboard/domains" prefetch={false}>Learn more</Link>
        </>
      )}
      <button onClick={dismiss} aria-label="Dismiss announcement" className="ann-x">×</button>
    </div>
  )
}
