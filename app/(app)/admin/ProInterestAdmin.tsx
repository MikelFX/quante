'use client'

// Admin → Pro interest test (/api/admin/pricing-interest): how many visitors the calculator showed
// Pro as cheapest, and how many pressed „I'm interested“. Read only.
import { useEffect, useState } from 'react'

type S = { views: number; clicks: number; rate: number | null }
const pct = (r: number | null) => (r == null ? 'None yet' : `${Math.round(r * 1000) / 10} %`)

export function ProInterestAdmin() {
  const [d, setD] = useState<{ setUp: boolean; all?: S; last14?: S; firstAt?: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/admin/pricing-interest', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) }))
      .then(({ ok, body }) => (ok && body ? setD(body) : setError(body?.error ?? 'Could not load.')))
      .catch(() => setError('Could not load.'))
  }, [])
  const row = (label: string, s?: S) => <tr><th scope="row">{label}</th><td>{s?.views ?? 0}</td><td>{s?.clicks ?? 0}</td><td>{pct(s?.rate ?? null)}</td></tr>
  return (
    <section id="pro" className="q-card q-pad am-part">
      <header><h2 className="q-h2">Would people pay $149 a month?</h2></header>
      <p className="q-sub">How often the calculator for agencies said that a Pro plan would be the cheapest, and how many people pressed that they are interested. It is not for sale and nobody pays anything.</p>
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {d && !d.setUp && <p className="q-note">Run <code>supabase/migration-pro-interest.sql</code> first.</p>}
      {d?.setUp && (
        <table className="q-table am-num">
          <thead><tr><td /><th scope="col">Saw it</th><th scope="col">Interested</th><th scope="col">Share</th></tr></thead>
          <tbody>{row('Last 14 days', d.last14)}{row('Ever', d.all)}</tbody>
        </table>
      )}
    </section>
  )
}
