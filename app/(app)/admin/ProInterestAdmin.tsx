'use client'

// Admin → Pro interest test (/api/admin/pricing-interest): how many visitors the calculator showed
// Pro as cheapest, and how many pressed „I'm interested“. Read only.
import { useEffect, useState } from 'react'

type S = { views: number; clicks: number; rate: number | null }
const mono = 'var(--q-mono)'
const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 1000) / 10} %`)

export function ProInterestAdmin() {
  const [d, setD] = useState<{ setUp: boolean; all?: S; last14?: S; firstAt?: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/admin/pricing-interest', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) }))
      .then(({ ok, body }) => (ok && body ? setD(body) : setError(body?.error ?? 'Could not load.')))
      .catch(() => setError('Could not load.'))
  }, [])
  const row = (label: string, s?: S) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', gap: 8, padding: '8px 12px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .07)', fontSize: 13 }}>
      <span>{label}</span><b>{s?.views ?? 0}</b><b>{s?.clicks ?? 0}</b><b>{pct(s?.rate ?? null)}</b>
    </div>
  )
  return (
    <section style={{ marginBottom: '2.5rem' }}>
      <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Pro 149 USD — interest test</h2>
      <p style={{ fontSize: 12, color: 'var(--q-fg3)', marginBottom: 10 }}>Views = the Agency page&apos;s calculator showed Pro as the cheapest way (once per visitor a day). Clicks = „I&apos;m interested“. Not for sale; nothing charged.</p>
      {error && <p style={{ fontSize: 12, color: 'var(--q-danger-text)' }}>{error}</p>}
      {d && !d.setUp && <p style={{ fontSize: 12, fontFamily: mono, color: 'var(--q-fg3)' }}>Not set up: run supabase/migration-pro-interest.sql.</p>}
      {d?.setUp && (
        <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', gap: 8, padding: '8px 12px', fontSize: 11, fontFamily: mono, color: 'var(--q-fg4)' }}>
            <span /><span>Views</span><span>Clicks</span><span>Click rate</span>
          </div>
          {row('Last 14 days', d.last14)}
          {row('All time', d.all)}
        </div>
      )}
    </section>
  )
}
