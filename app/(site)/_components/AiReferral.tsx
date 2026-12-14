'use client'
import { useEffect } from 'react'
import { aiReferralSource } from '@/lib/agents/referrals'

// Counts a visit that came from an AI assistant's answer (ChatGPT, Perplexity, Claude …) — once per
// page load, only when the referrer or utm_source names an assistant. No cookie, nothing stored in
// the browser, no identifier: the server keeps a counter per day, assistant and page
// (lib/agents/referrals.ts). The layout stays mounted across client navigation, so a visit is one hit.
export function AiReferral() {
  useEffect(() => {
    const utm = new URLSearchParams(window.location.search).get('utm_source')
    const ref = document.referrer
    if (!aiReferralSource(ref, utm)) return
    const body = JSON.stringify({ referrer: ref, utm, path: window.location.pathname })
    try {
      if (!navigator.sendBeacon?.('/api/agent/v1/referral', new Blob([body], { type: 'application/json' }))) {
        fetch('/api/agent/v1/referral', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
      }
    } catch { /* never break the page */ }
  }, [])
  return null
}
