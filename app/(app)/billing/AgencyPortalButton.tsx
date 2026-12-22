'use client'

import { useState } from 'react'

export function AgencyPortalButton({ stripeReady }: { stripeReady: boolean }) {
  const [loading, setLoading] = useState(false)

  async function handlePortal() {
    if (!stripeReady || loading) return
    setLoading(true)
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const data = await res.json()
      if (data.url) window.location.href = data.url
      else alert(data.error ?? 'Could not open billing portal.')
    } catch {
      alert('Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  if (!stripeReady) return null

  return (
    <button type="button" className="q-btn q-btn-gl" onClick={handlePortal} disabled={loading}>
      {loading ? 'Opening…' : 'Manage the subscription'}
    </button>
  )
}
