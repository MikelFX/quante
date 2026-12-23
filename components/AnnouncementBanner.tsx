'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePublicPathname } from '@/components/usePublicPathname'
import { domainProvider } from '@/lib/site-config'
import { isSiteRoute } from '@/lib/site-routes'
import { CREDIT_PROMO } from '@/lib/credit-packs'
import { FOUNDERS_STRIP, stripKind, stripSeats, type StripSeats } from '@/lib/quante-strip'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { useToolLang } from '@/components/useToolLang'

// The holiday credit offer while it runs, then the founders' program through January (its seats read
// live; not set up or full = not shown), otherwise the domains news. Each has its own dismiss key.
const KEYS = {
  promo: `quante_banner_${CREDIT_PROMO.id}_dismissed`,
  founders: `quante_banner_${FOUNDERS_STRIP.id}_dismissed`,
  domains: 'quante_banner_v1_dismissed',
} as const
type Kind = keyof typeof KEYS
const BANNER_H_PX = 40

const isStartPath = (p: string | null | undefined) => p === '/start' || !!p?.startsWith('/start/')

const PROMO_WORDS = {
  cs: { credits: 'kreditů navíc', long: 'Vánoční akce na každý balíček kreditů, cena stejná.', buy: 'Koupit' },
  en: { credits: 'extra credits', long: 'Holiday offer on every credit pack, same price.', buy: 'Buy credits' },
  de: { credits: 'Credits extra', long: 'Weihnachtsaktion auf jedes Credit-Paket, gleicher Preis.', buy: 'Kaufen' },
  ru: { credits: 'кредитов', long: 'Новогодняя акция на каждый пакет кредитов, цена та же.', buy: 'Купить' },
} as const

const FOUNDER_WORDS = {
  cs: { tag: (n: number) => `Prvních ${n} obchodů`, long: (p: number) => `Ukážeme je na stránce Studia${p ? ` a dostanou ${p} měsíce hostingu zdarma` : ''}.`, left: (l: number) => `Volných míst: ${l}`, go: 'Přihlásit obchod' },
  en: { tag: (n: number) => `The first ${n} stores`, long: (p: number) => `We show them on our Studio page${p ? `, and they get ${p} months of free hosting` : ''}.`, left: (l: number) => `${l} ${l === 1 ? 'seat' : 'seats'} left`, go: 'Apply' },
  de: { tag: (n: number) => `Die ersten ${n} Shops`, long: (p: number) => `Wir zeigen sie auf unserer Studio-Seite${p ? `, dazu ${p} Monate Hosting gratis` : ''}.`, left: (l: number) => `Freie Plätze: ${l}`, go: 'Anmelden' },
  ru: { tag: (n: number) => `Первые ${n} магазинов`, long: (p: number) => `Покажем их на странице Studio${p ? ` и дадим ${p} месяца хостинга бесплатно` : ''}.`, left: (l: number) => `Свободных мест: ${l}`, go: 'Подать заявку' },
} as const

export function AnnouncementBanner() {
  const [kind, setKind] = useState<Kind | null>(null)
  const [seats, setSeats] = useState<StripSeats | null>(null)
  const pathname = usePublicPathname()
  // The tool pages speak the visitor's language (lib/quante-lang.ts); the rest of the app is English.
  const lang = useToolLang(pathname ?? '/') ?? 'en'
  const w = PROMO_WORDS[lang]
  const f = FOUNDER_WORDS[lang]

  useEffect(() => {
    const show = (k: Kind) => setKind(localStorage.getItem(KEYS[k]) ? null : k)
    const now = stripKind()
    if (now !== 'founders') { show(now ?? 'domains'); return }
    if (localStorage.getItem(KEYS.founders)) return
    const ctl = new AbortController()
    fetch('/api/founders', { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const s = stripSeats(j); setSeats(s); show(s ? 'founders' : 'domains') })
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  const visible = kind !== null

  // The website pages have their own offer notes; Plnolet is its own service and a supplier's order
  // page is not for our customers; Creator is an editor that needs the whole screen; /start is where a
  // new visitor decides whether to go on, so it shows the free credits instead of selling (owner
  // 2026-12-23, app/start/StartClient.tsx). There the bar is not drawn and takes no room, also after
  // a client navigation.
  const here = !isSiteRoute(pathname) && !pathname?.startsWith('/plnolet') && !pathname?.startsWith('/supplier-order') && !pathname?.startsWith('/creator') && !isStartPath(pathname)
  useEffect(() => {
    document.documentElement.style.setProperty('--banner-h', visible && here ? `${BANNER_H_PX}px` : '0px')
  }, [visible, here])

  function dismiss() {
    if (kind) localStorage.setItem(KEYS[kind], '1')
    setKind(null)
  }

  if (!visible || !here) return null

  return (
    <div role="banner" className="ann">
      {kind === 'promo' ? (
        <>
          <b>+{CREDIT_PROMO.percent} % {w.credits}</b>
          <span className="ann-long">{w.long}</span>
          <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale={lang} className="ann-count" />
          <Link href="/billing">{w.buy}</Link>
        </>
      ) : kind === 'founders' && seats ? (
        <>
          <b>{f.tag(seats.seats)}</b>
          <span className="ann-long">{f.long(seats.perkMonths)}</span>
          <span className="ann-count">{f.left(seats.left)}</span>
          <Link href="/founders" prefetch={false}>{f.go}</Link>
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
