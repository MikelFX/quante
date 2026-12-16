'use client'

import { useEffect, useState } from 'react'

// Counts down to a real end of an offer (CREDIT_PROMO.endsAt). Nothing is invented: when the
// time is up it says the offer has ended, and it never restarts. Rendered only after mount
// (the server doesn't know the visitor's clock), so the static HTML shows the fixed end date.

function parts(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000))
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), min: m % 60 }
}

type L = 'cs' | 'en' | 'de' | 'ru'
const W = {
  cs: { until: (d: string) => `Platí do ${d}.`, ended: 'Akce skončila.', left: 'Končí za', d: 'd', tz: '' },
  en: { until: (d: string) => `Until ${d}.`, ended: 'The offer has ended.', left: 'Ends in', d: 'd', tz: ' Prague time' },
  de: { until: (d: string) => `Gültig bis ${d}.`, ended: 'Die Aktion ist beendet.', left: 'Endet in', d: 'T', tz: ' Prager Zeit' },
  ru: { until: (d: string) => `До ${d}.`, ended: 'Акция закончилась.', left: 'Закончится через', d: 'д', tz: ' по пражскому времени' },
} as const

export function endDateLabel(endsAt: string, locale: L): string {
  // The last minute of the offer in Prague time (endsAt is exclusive).
  const last = new Date(Date.parse(endsAt) - 60000)
  if (locale === 'cs') return last.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' })
  const loc = { en: 'en-GB', de: 'de-DE', ru: 'ru-RU' }[locale]
  return last.toLocaleString(loc, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' }) + W[locale].tz
}

export function PromoCountdown({ endsAt, locale = 'cs', className }: { endsAt: string; locale?: L; className?: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(id)
  }, [])

  const end = Date.parse(endsAt)
  const w = W[locale]
  const until = w.until(endDateLabel(endsAt, locale))
  if (now === null) return <span className={className}>{until}</span>
  if (now >= end) return <span className={className}>{w.ended}</span>

  const { d, h, min } = parts(end - now)
  const left = `${w.left} ${d > 0 ? `${d} ${w.d} ` : ''}${h} ${locale === 'ru' ? 'ч' : 'h'} ${min} ${locale === 'ru' ? 'мин' : 'min'}`
  return (
    <span className={className} title={until}>
      <time dateTime={new Date(end).toISOString()} suppressHydrationWarning>{left}</time>
    </span>
  )
}
