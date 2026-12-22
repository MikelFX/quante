'use client'

// Admin → Sandbox, services (/api/admin/qbox/services): what agents sell, their sales and reports, and
// one click to block a service (it leaves the directory and the gateway stops calling it). Unblock
// puts it back as paused; the seller switches it live again.

import { useEffect, useState } from 'react'

interface Service {
  slug: string; name: string; sellerId: string; priceUsd: string; status: string; wallet: string; network: string
  blockedReason: string | null; listedAt: string; upstream: string
  stats: { paidCalls: number; failedCalls: number; earnedUsd: string; buyers: number }
  reports: Array<{ reason: string; reporter: string | null; at: string }>
}
interface Data {
  setUp: boolean; services: Service[]
  stats: { servicesLive: number; sellers: number; buyers: number; paidCalls: number; volumeUsd: string } | null
}

export function QboxServicesAdmin() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let off = false
    fetch('/api/admin/qbox/services', { cache: 'no-store' })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (off) return
        if (!res.ok || !body) setError(body?.error ?? `Could not load (${res.status}).`)
        else setData(body as Data)
      })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [tick])

  async function act(slug: string, action: 'block' | 'unblock') {
    let reason: string | null = null
    if (action === 'block') {
      reason = window.prompt('Block this service? It leaves the directory and stops answering. Reason (shown to the seller):', '')
      if (reason === null) return
    }
    setBusy(slug); setError(null)
    const res = await fetch('/api/admin/qbox/services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, action, reason }) })
    const body = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok) { setError(body?.error ?? 'Could not save.'); return }
    setTick((t) => t + 1)
  }

  return (
    <>
      <h3 className="q-h3">What agents sell</h3>
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {data && !data.setUp && <p className="q-note">Run <code>supabase/migration-qbox-services.sql</code> first.</p>}
      {data?.stats && data.stats.servicesLive > 0 && <p className="q-sub">{data.stats.servicesLive} live from {data.stats.sellers} sellers. {data.stats.buyers} buyers paid for {data.stats.paidCalls} calls, ${data.stats.volumeUsd} in all.</p>}
      {data?.setUp && data.services.length === 0 && <p className="am-none">Nothing yet.</p>}
      {data?.setUp && data.services.length > 0 && (
        <ul className="am-list">
          {data.services.map((s) => (
            <li key={s.slug}>
              <div>
                <div className="am-head">
                  <b>{s.name}</b>
                  <span className="q-tag" data-c={s.status === 'live' ? 'green' : s.status === 'blocked' ? 'red' : undefined}>{s.status}</span>
                  {s.reports.length > 0 && <span className="q-tag" data-c="yellow">{s.reports.length} {s.reports.length === 1 ? 'report' : 'reports'}</span>}
                </div>
                <p>/{s.slug}, ${s.priceUsd} a call. {s.stats.paidCalls} paid calls from {s.stats.buyers} buyers, ${s.stats.earnedUsd}. Seller {s.sellerId}, runs at {s.upstream}.</p>
                {s.blockedReason && <p data-err>Blocked: {s.blockedReason}</p>}
                {s.reports.slice(0, 3).map((r, i) => <p key={i}>“{r.reason}”{r.reporter ? `, ${r.reporter}` : ''}</p>)}
              </div>
              <div className="am-acts">
                {s.status === 'blocked'
                  ? <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => void act(s.slug, 'unblock')}>Unblock</button>
                  : s.status !== 'removed' && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => void act(s.slug, 'block')}>Block</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
