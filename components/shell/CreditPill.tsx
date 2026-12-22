'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

interface BalanceData {
  balance: number | null
  tier?: string
  // Set by /api/credits/balance when the welcome grant is waiting on a verified email.
  verificationRequired?: boolean
}

const VERIFY_HINT = 'Verify your email to receive your free credits'

/** The balance in the app's bar and list of pages: a coin and a number, "Agency" on that plan. Leads
 *  to Billing. `words` spells the unit out. Styles: app/(app)/app.css. */
export function CreditPill({ words = false }: { words?: boolean }) {
  const [data, setData] = useState<BalanceData | null>(null)

  useEffect(() => {
    fetch('/api/credits/balance')
      .then((r) => r.json())
      .then((d: BalanceData) => setData(d))
      .catch(() => setData({ balance: 0 }))
  }, [])

  if (data?.tier === 'agency') return <Link href="/billing" className="ad-app-coins"><i aria-hidden="true" />Agency</Link>

  const balance = data?.balance ?? 0
  const verify = data?.verificationRequired === true
  return (
    <Link
      href="/billing"
      className="ad-app-coins"
      data-verify={verify || undefined}
      title={verify ? VERIFY_HINT : undefined}
      aria-label={data === null ? 'Credits' : verify ? `${balance} credits. ${VERIFY_HINT}.` : `${balance} credits`}
    >
      <i aria-hidden="true" />
      {data === null ? '…' : balance}
      {verify ? <small>verify your email</small> : words && <small>credits</small>}
    </Link>
  )
}
