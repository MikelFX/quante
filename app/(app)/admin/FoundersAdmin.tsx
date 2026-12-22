'use client'

// Admin → Founders (/api/admin/founders, CLAUDE.md §13zza): applications to „Prvních 20 obchodů“.
// Approve = the store shows on the quantecode.com overview as a real reference, the seat counter
// drops by one and the perk (FOUNDERS.perkMonths of free hosting, lib/founders/perk.ts) is granted once. Reject / back to pending take it
// off the overview again. Name and sentence can be tidied before approving.

import { useEffect, useState } from 'react'
import type { FounderStatus } from '@/lib/founders/model'

const mono = 'var(--q-mono)'

interface Row {
  id: string; created_at: string; user_id: string; project_id: string | null; store_name: string; store_url: string | null
  public_text: string; note: string; status: FounderStatus; decided_at: string | null
  hosting_until: string | null; perk_granted_at: string | null; withdrawn_at: string | null
}
interface Seats { seats: number; taken: number; left: number; full: boolean; perkMonths: number }

const LABEL: Record<FounderStatus, string> = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' }
const COLOR: Record<FounderStatus, string> = { pending: 'var(--q-warn)', approved: 'var(--q-ok)', rejected: 'var(--q-fg3)', withdrawn: 'var(--q-fg4)' }
const box: React.CSSProperties = { border: '2px solid var(--q-edge)', overflow: 'hidden' }
const small: React.CSSProperties = { fontSize: 13.5, color: 'var(--q-fg3)' }
const field: React.CSSProperties = { minWidth: 0, fontSize: 14.5, padding: '6px 9px', background: 'transparent', color: 'var(--q-fg)', border: '2px solid var(--q-edge)' }
const btn: React.CSSProperties = { fontSize: 14.5, padding: '6px 12px', border: '2px solid var(--q-edge)', background: 'none', color: 'var(--q-fg2)', cursor: 'pointer' }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function FoundersAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [seats, setSeats] = useState<Seats | null>(null)
  const [setUp, setSetUp] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, { name?: string; text?: string }>>({})

  useEffect(() => {
    let off = false
    fetch('/api/admin/founders', { cache: 'no-store' })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (off) return
        if (!res.ok || !body) { setError(body?.error ?? `Could not load (${res.status}).`); return }
        setSetUp(body.setUp)
        setSeats(body)
        setRows(body.applications as Row[])
      })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [])

  async function save(id: string, patch: { status?: Exclude<FounderStatus, 'withdrawn'>; name?: string; text?: string }) {
    setBusy(id); setError(null)
    const res = await fetch('/api/admin/founders', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...patch }) })
    const body = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok) { setError(body?.error ?? 'Could not save.'); return }
    if (body.perkError) setError(body.perkError)
    else if (body.perkNote) setError(body.perkNote)
    const next = (rows ?? []).map((x) => (x.id === id ? (body.application as Row) : x))
    setRows(next)
    setDrafts((d) => { const c = { ...d }; delete c[id]; return c })
    const taken = next.filter((r) => r.status === 'approved').length
    setSeats((s) => (s ? { ...s, taken, left: s.seats - taken, full: taken >= s.seats } : s))
  }

  const waiting = (rows ?? []).filter((r) => r.status === 'pending').length

  return (
    <section style={{ marginBottom: '2.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
        <h1 style={{ fontSize: 17, fontWeight: 600, margin: 0 }}>Founders · first {seats?.seats ?? 20} stores</h1>
        <span style={small}>{seats && setUp ? `${seats.taken}/${seats.seats} approved · ${waiting} waiting` : '…'}</span>
      </div>
      <p style={{ fontSize: 14.5, color: 'var(--q-fg3)', margin: '0 0 12px' }}>
        Approve = the store shows on quantecode.com as a real reference, the counter of free seats drops and the owner gets
        {seats?.perkMonths ? ` ${seats.perkMonths} months of free hosting for that store (once: the free period, and a paid hosting subscription's next charge, move ${seats.perkMonths} months later)` : ' no hosting perk (perk is 0)'}. Every applicant ticked that the store may be shown.
      </p>
      {error && <p role="alert" style={{ fontSize: 14.5, color: 'var(--q-warn-text, var(--q-warn))', margin: '0 0 10px' }}>{error}</p>}
      {!setUp && (
        <p style={{ fontSize: 14.5, color: 'var(--q-fg3)' }}>
          Not set up yet: run <code style={{ fontFamily: 'var(--q-code)' }}>supabase/migration-founders.sql</code>. Until then the overview shows no founders block and nobody can apply.
        </p>
      )}
      {setUp && rows && rows.length === 0 && <p style={{ fontSize: 14.5, color: 'var(--q-fg3)' }}>No applications yet.</p>}
      {rows && rows.length > 0 && (
        <div style={box}>
          {rows.map((r) => {
            const d = drafts[r.id] ?? {}
            const dirty = (d.name !== undefined && d.name !== r.store_name) || (d.text !== undefined && d.text !== r.public_text)
            const locked = busy === r.id || r.status === 'withdrawn'
            return (
              <div key={r.id} style={{ display: 'grid', gap: 8, padding: '12px 14px', borderBottom: '1.5px solid var(--q-line)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ width: 7, height: 7, background: COLOR[r.status], flex: 'none' }} aria-hidden="true" />
                  <b style={{ fontSize: 15 }}>{r.store_name}</b>
                  {r.store_url && <a href={r.store_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14.5, color: 'var(--q-fg2)' }}>{r.store_url.replace(/^https:\/\//, '')} ↗</a>}
                  <span style={{ ...small, marginLeft: 'auto' }}>{LABEL[r.status]} · {when(r.created_at)}{r.perk_granted_at && r.hosting_until ? ` · free hosting until ${day(r.hosting_until)}` : ''}</span>
                </div>
                {r.note && <p style={{ fontSize: 14.5, color: 'var(--q-fg3)', margin: 0 }}>Note: {r.note}</p>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input aria-label="Name shown" value={d.name ?? r.store_name} disabled={locked} maxLength={60}
                    onChange={(e) => setDrafts((x) => ({ ...x, [r.id]: { ...x[r.id], name: e.target.value } }))} className="q-in" style={{ flex: '0 1 180px' }} />
                  <input aria-label="Sentence shown" value={d.text ?? r.public_text} disabled={locked} maxLength={160}
                    onChange={(e) => setDrafts((x) => ({ ...x, [r.id]: { ...x[r.id], text: e.target.value } }))} className="q-in" style={{ flex: '1 1 260px' }} />
                  <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked || !dirty} onClick={() => save(r.id, { name: d.name, text: d.text })}>Save text</button>
                </div>
                {r.status !== 'withdrawn' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {r.status !== 'approved' && (
                      <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked || !!seats?.full} onClick={() => save(r.id, { status: 'approved' })}>Approve</button>
                    )}
                    {r.status === 'approved' && !r.perk_granted_at && (seats?.perkMonths ?? 0) > 0 && (
                      <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'approved' })}>Retry free hosting</button>
                    )}
                    {r.status !== 'rejected' && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'rejected' })}>Reject</button>}
                    {r.status !== 'pending' && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'pending' })}>Back to waiting</button>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
