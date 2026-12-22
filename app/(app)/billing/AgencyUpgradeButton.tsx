'use client'

import { useState } from 'react'
import { AGENCY_ANNUAL_USD, AGENCY_MONTHLY_USD } from '@/lib/config'

// Starts the Agency subscription checkout (POST /api/stripe/agency-checkout). It lives here in the
// app because the website (another host, no sign-in) can only link to Billing — see lib/domains.ts.
export function AgencyUpgradeButton({ stripeReady }: { stripeReady: boolean }) {
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')
  // Yearly is pre-selected: it's the better deal (two months free) and says so.
  const [interval, setInterval] = useState<'month' | 'year'>('year')

  async function start() {
    if (!stripeReady || loading) return
    setLoading(true)
    setMsg('')
    try {
      const res = await fetch('/api/stripe/agency-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interval }),
      })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (data.url) {
        window.location.assign(data.url)
        return
      }
      setMsg(data.error ?? 'Could not open the payment. Please try again.')
    } catch {
      setMsg('Could not open the payment. Please try again.')
    }
    setLoading(false)
  }

  if (!stripeReady) return null

  return (
    <div className="bl-up">
      <div className="q-seg" role="radiogroup" aria-label="Billing period">
        <button type="button" role="radio" aria-checked={interval === 'month'} onClick={() => setInterval('month')}>
          ${AGENCY_MONTHLY_USD} a month
        </button>
        <button type="button" role="radio" aria-checked={interval === 'year'} onClick={() => setInterval('year')}>
          ${AGENCY_ANNUAL_USD.toLocaleString('en-US')} a year
        </button>
      </div>
      <button type="button" className="q-btn" onClick={start} disabled={loading}>
        {loading ? 'Opening the payment…' : `Get Agency, paid ${interval === 'year' ? 'yearly' : 'monthly'}`}
      </button>
      <span aria-live="polite">{msg}</span>
    </div>
  )
}
