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
  cs: { credits: 'kreditů navíc', long: 'Vánoční akce na každý balíček kreditů, cena stejná ·', buy: 'Koupit →' },
  en: { credits: 'extra credits', long: 'Holiday offer on every credit pack, same price ·', buy: 'Buy credits →' },
  de: { credits: 'Credits extra', long: 'Weihnachtsaktion auf jedes Credit-Paket, gleicher Preis ·', buy: 'Kaufen →' },
  ru: { credits: 'кредитов сверху', long: 'Новогодняя акция на каждый пакет кредитов, цена та же ·', buy: 'Купить →' },
} as const

export function AnnouncementBanner() {
  const [visible, setVisible] = useState(false)
  const [promo, setPromo] = useState(false)
  const pathname = usePublicPathname()
  // The Quante tool pages speak the visitor's language (lib/quante-lang.ts); the rest of the app is English.
  const lang = useToolLang(pathname ?? '/') ?? 'en'
  const w = PROMO_WORDS[lang]
  const key = promo ? PROMO_KEY : DOMAINS_KEY

  useEffect(() => {
    const isPromo = isCreditPromoActive()
    setPromo(isPromo)
    if (!localStorage.getItem(isPromo ? PROMO_KEY : DOMAINS_KEY)) {
      setVisible(true)
      document.documentElement.style.setProperty('--banner-h', `${BANNER_H_PX}px`)
    }
  }, [])

  // /qads carries the Quante pages' own offer strip (PromoBar) while the offer runs: there the bar
  // is not drawn and takes no room (its sticky nav reads --banner-h), also after a client navigation.
  // The Content Creator (/creator) wears the cream AssetraDigital look, without the app's dark bar.
  const creator = pathname === '/creator' || !!pathname?.startsWith('/creator/')
  const ownStrip = promo && pathname === '/qads' || creator
  useEffect(() => {
    if (visible) document.documentElement.style.setProperty('--banner-h', ownStrip ? '0px' : `${BANNER_H_PX}px`)
  }, [visible, ownStrip])

  function dismiss() {
    setVisible(false)
    localStorage.setItem(key, '1')
    document.documentElement.style.setProperty('--banner-h', '0px')
  }

  // Quante announcement — not part of the AssetraDigital website.
  // Plnolet (age verification) is its own service: no Quante chrome on its pages.
  if (ownStrip) return null
  if (!visible || isSiteRoute(pathname) || pathname?.startsWith('/plnolet')) return null

  return (
    <div
      role="banner"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        height: BANNER_H_PX,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--q-bg)',
        borderBottom: '1px solid rgb(var(--q-ink-rgb) / 0.06)',
        fontSize: 13,
        color: 'var(--q-fg)',
        padding: '0 56px',
        gap: 6,
      }}
    >
      {promo ? (
        <>
          <span className="ann-promo">+{CREDIT_PROMO.percent} % {w.credits}</span>
          <span className="ann-long">{w.long}</span>
          <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale={lang} className="ann-count" />
          <Link href="/billing" className="ann-cta">{w.buy}</Link>
        </>
      ) : (<>
      <span className="ann-new" style={{ fontFamily: 'var(--q-mono)', fontSize: 10.5, letterSpacing: '.09em', color: 'var(--q-acc-text)', marginRight: 6 }}>
        NEW
      </span>
      {/* The bar has a fixed height (--banner-h): on phones only the short version fits one line. */}
      Connect your own domain<span className="ann-long"> to your store, powered by {domainProvider.name}</span>{' '}
      <Link
        href="/dashboard/domains"
        prefetch={false}
        style={{ color: 'var(--q-fg)', textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap' }}
      >
        Learn more →
      </Link>
      </>)}
      <button
        onClick={dismiss}
        aria-label="Dismiss announcement"
        className="q-tap"
        style={{
          position: 'absolute',
          right: 14,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'rgb(var(--q-ink-rgb) / .65)',
          fontSize: 18,
          lineHeight: 1,
          padding: '4px 6px',
          borderRadius: 4,
        }}
      >
        ×
      </button>
    </div>
  )
}
