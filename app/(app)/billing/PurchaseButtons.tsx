'use client'

import { useState } from 'react'
import type { CreditPack } from '@/lib/stripe'
import { packTotalCredits, promoBonusCredits } from '@/lib/pricing'
import { CREDIT_COSTS } from '@/lib/config'

interface Props {
  packs: CreditPack[]
  stripeReady: boolean
}

export function PurchaseButtons({ packs, stripeReady }: Props) {
  // One clock for the whole list, read once per render (the offer bonus depends on it).
  const now = new Date()
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handlePurchase(packId: string) {
    if (!stripeReady) return
    setLoading(packId)
    setError(null)
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to create checkout session.')
      window.location.href = data.url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setLoading(null)
    }
  }

  return (
    <>
      <div className="bl-packs">
        {packs.map((pack) => {
          const promo = promoBonusCredits(pack, now)
          return (
            <div key={pack.id} className="q-card bl-pack" data-popular={pack.popular || undefined}>
              {pack.popular && <span className="q-tag" data-c="yellow">Most popular</span>}
              <p className="bl-pack-n" suppressHydrationWarning>{packTotalCredits(pack, now)} <small>credits</small></p>
              <p className="q-sub" suppressHydrationWarning>
                {(pack.bonusCredits || promo > 0) && (
                  <>{pack.credits}{pack.bonusCredits ? ` + ${pack.bonusCredits} bonus` : ''}{promo > 0 ? ` + ${promo} holiday` : ''}<br /></>
                )}
                enough for {Math.floor(packTotalCredits(pack, now) / CREDIT_COSTS.generate)} stores, ${(pack.priceCents / 100 / packTotalCredits(pack, now)).toFixed(2)} per credit
              </p>
              <div className="bl-pack-buy">
                <strong>{pack.priceDisplay}</strong>
                <button type="button" className={`q-btn${pack.popular ? '' : ' q-btn-gl'}`} onClick={() => handlePurchase(pack.id)} disabled={!stripeReady || loading !== null}>
                  {loading === pack.id ? 'Opening…' : 'Buy'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {error && <p className="q-note" data-c="err" role="alert" style={{ margin: '16px 0 0' }}>{error}</p>}
    </>
  )
}
