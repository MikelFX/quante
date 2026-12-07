'use client'

// Admin → Domains (/api/admin/domains): is buying a domain through Namecheap working right now?
// Shows missing env vars, the static-IP proxy, the Namecheap balance (registrations are paid
// from it) and, when a call fails, Namecheap's error with what to do. Read-only, costs nothing.

import { useCallback, useEffect, useState } from 'react'

const mono = 'var(--q-mono)'

interface Health {
  ok: boolean | null
  sandbox: boolean
  proxy: string | null
  missing: string[]
  problems: string[]
  balance: { available: number; currency: string } | null
  error: { number: string; message: string; hint: string } | null
}

const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'baseline', padding: '9px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)', fontSize: 12.5 }
const key: React.CSSProperties = { width: 130, flex: 'none', fontSize: 11, fontFamily: mono, color: 'var(--q-fg4)' }

export function DomainsAdmin() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (live: boolean) => {
    setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/admin/domains${live ? '?live=1' : ''}`, { cache: 'no-store' })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body) setError(body?.error ?? `Could not load (${res.status}).`)
      else setHealth(body as Health)
    } catch {
      setError('Could not load.')
    }
    setBusy(false)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => { void load(false) }, 0)
    return () => clearTimeout(t)
  }, [load])

  const state = !health ? null
    : health.missing.length ? 'Not set up'
    : health.ok === null ? (health.problems.length ? 'Setup problem' : 'Set up — press Test connection')
    : health.ok ? 'Working' : 'Not working'
  const color = !health || health.ok === null ? (health?.problems.length ? 'var(--q-danger)' : 'var(--q-fg4)') : health.ok ? 'var(--q-ok)' : 'var(--q-danger)'
  const low = health?.balance && health.balance.available < 20

  return (
    <section style={{ marginBottom: '2.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
        <h1 style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-.02em', margin: 0 }}>Domains (Namecheap)</h1>
        <button
          onClick={() => { void load(true) }}
          disabled={busy}
          className="q-btn"
          style={{ fontSize: 12, padding: '6px 12px', opacity: busy ? 0.6 : 1 }}
        >
          {busy ? 'Checking…' : 'Test connection'}
        </button>
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--q-fg3)', margin: '0 0 12px' }}>
        Customers search and buy domains in Studio → Publish. Registrations are paid from the Namecheap balance after the customer pays; with too little balance the checkout does not open. Test connection makes one Namecheap call (counts against the proxy’s monthly requests).
      </p>
      {error && <p role="alert" style={{ fontSize: 12.5, color: 'var(--q-danger-text)', margin: '0 0 10px' }}>{error}</p>}
      {health && (
        <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden' }}>
          <div style={row}>
            <span style={key}>status</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, background: color }} />
              {state}{health.sandbox ? ' · sandbox' : ''}
            </span>
          </div>
          <div style={row}>
            <span style={key}>static IP proxy</span>
            <span style={{ fontFamily: mono, color: health.proxy ? 'var(--q-fg)' : 'var(--q-fg3)' }}>{health.proxy ?? 'none'}</span>
          </div>
          <div style={row}>
            <span style={key}>balance</span>
            <span style={{ fontFamily: mono, color: low ? 'var(--q-warn-text)' : 'var(--q-fg)' }}>
              {health.balance ? `${health.balance.available.toFixed(2)} ${health.balance.currency}${low ? ' — top up soon' : ''}` : '—'}
            </span>
          </div>
          {health.missing.length > 0 && (
            <div style={row}>
              <span style={key}>missing env</span>
              <span style={{ fontFamily: mono }}>{health.missing.join(', ')}</span>
            </div>
          )}
          {health.problems.map((p) => (
            <div key={p} style={row}>
              <span style={key}>problem</span>
              <span>{p}</span>
            </div>
          ))}
          {health.error && (
            <div style={{ ...row, borderBottom: 'none', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: mono, fontSize: 11.5, color: 'var(--q-danger-text)' }}>
                Namecheap error {health.error.number}: {health.error.message}
              </span>
              <span style={{ color: 'var(--q-fg2)' }}>{health.error.hint}</span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
