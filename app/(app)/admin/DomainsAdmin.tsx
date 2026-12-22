'use client'

// Admin → Domains (/api/admin/domains): is buying a domain through Namecheap working right now?
// Shows missing env vars, the static-IP proxy, the Namecheap balance (registrations are paid
// from it) and, when a call fails, Namecheap's error with what to do. Read-only, costs nothing.

import { useCallback, useEffect, useState } from 'react'

interface Health {
  ok: boolean | null
  sandbox: boolean
  proxy: string | null
  missing: string[]
  problems: string[]
  balance: { available: number; currency: string } | null
  error: { number: string; message: string; hint: string } | null
}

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
    : health.ok === null ? (health.problems.length ? 'Something is wrong in the setup' : 'Set up, not tested yet')
    : health.ok ? 'Works' : 'Does not work'
  const tone = !health || health.ok === null ? (health?.problems.length || health?.missing.length ? 'red' : 'yellow') : health.ok ? 'green' : 'red'
  const low = health?.balance && health.balance.available < 20

  return (
    <section id="domains" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Domains</h2>
        {health && <span className="q-tag" data-c={tone}>{state}{health.sandbox ? ', test mode' : ''}</span>}
        <button type="button" onClick={() => { void load(true) }} disabled={busy} className="q-btn q-btn-gl q-btn-s">{busy ? 'Testing…' : 'Test it now'}</button>
      </header>
      <p className="q-sub">Merchants buy a domain in the Studio under Publish. We pay Namecheap from the balance below once the merchant has paid. When it is too low, nobody can buy. A test is one call to Namecheap.</p>
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {health && (
        <dl className="q-facts">
          <div><dt>Balance at Namecheap</dt><dd>{health.balance ? `${health.balance.available.toFixed(2)} ${health.balance.currency}${low ? ', top it up soon' : ''}` : 'Test it to see'}</dd></div>
          <div><dt>Fixed IP address</dt><dd>{health.proxy ?? 'None'}</dd></div>
          {health.missing.length > 0 && <div><dt>Missing in Vercel</dt><dd>{health.missing.join(', ')}</dd></div>}
        </dl>
      )}
      {health?.problems.map((p) => <p key={p} className="q-note" data-c="warn">{p}</p>)}
      {health?.error && <p className="q-note" data-c="err">Namecheap says {health.error.number}: {health.error.message}. {health.error.hint}</p>}
    </section>
  )
}
