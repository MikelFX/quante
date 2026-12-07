'use client'

import { useEffect, useState } from 'react'
import { isCreditPromoActive } from '@/lib/credit-packs'

// Shows its children only while the holiday credit offer runs (CREDIT_PROMO). `initial` is what
// the server decided when it rendered the page; the browser re-checks right away and every
// minute, so a page cached from inside the offer stops showing it the moment it ends.
export function PromoGate({ initial, children, fallback = null }: { initial: boolean; children: React.ReactNode; fallback?: React.ReactNode }) {
  const [on, setOn] = useState(initial)
  useEffect(() => {
    const check = () => setOn(isCreditPromoActive())
    check()
    const id = window.setInterval(check, 60000)
    return () => window.clearInterval(id)
  }, [])
  return <>{on ? children : fallback}</>
}
