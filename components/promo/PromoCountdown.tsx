'use client'

import { useEffect, useState } from 'react'

// Counts down to a real end of an offer (CREDIT_PROMO.endsAt). Nothing is invented: when the
// time is up it says the offer has ended, and it never restarts. Rendered only after mount
// (the server doesn't know the visitor's clock), so the static HTML shows the fixed end date.

function parts(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000))
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), min: m % 60 }
}

export function endDateLabel(endsAt: string, locale: 'cs' | 'en'): string {
  // The last minute of the offer in Prague time (endsAt is exclusive).
  const last = new Date(Date.parse(endsAt) - 60000)
  return locale === 'cs'
    ? last.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' })
    : last.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' }) + ' Prague time'
}

export function PromoCountdown({ endsAt, locale = 'cs', className }: { endsAt: string; locale?: 'cs' | 'en'; className?: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(id)
  }, [])

  const end = Date.parse(endsAt)
  const until = locale === 'cs' ? `Platí do ${endDateLabel(endsAt, 'cs')}.` : `Until ${endDateLabel(endsAt, 'en')}.`
  if (now === null) return <span className={className}>{until}</span>
  if (now >= end) return <span className={className}>{locale === 'cs' ? 'Akce skončila.' : 'The offer has ended.'}</span>

  const { d, h, min } = parts(end - now)
  const left = locale === 'cs'
    ? `Končí za ${d > 0 ? `${d} d ` : ''}${h} h ${min} min`
    : `Ends in ${d > 0 ? `${d} d ` : ''}${h} h ${min} min`
  return (
    <span className={className} title={until}>
      <time dateTime={new Date(end).toISOString()} suppressHydrationWarning>{left}</time>
    </span>
  )
}
