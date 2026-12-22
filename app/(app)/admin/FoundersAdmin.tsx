'use client'

// Admin → Founders (/api/admin/founders, CLAUDE.md §13zza): applications to the first 20 stores.
// Approve = the store shows on the website as a real reference, the seat counter
// drops by one and the perk (FOUNDERS.perkMonths of free hosting, lib/founders/perk.ts) is granted once. Reject / back to pending take it
// off the overview again. Name and sentence can be tidied before approving.

import { useEffect, useState } from 'react'
import type { FounderStatus } from '@/lib/founders/model'

interface Row {
  id: string; created_at: string; user_id: string; project_id: string | null; store_name: string; store_url: string | null
  public_text: string; note: string; status: FounderStatus; decided_at: string | null
  hosting_until: string | null; perk_granted_at: string | null; withdrawn_at: string | null
}
interface Seats { seats: number; taken: number; left: number; full: boolean; perkMonths: number }

const LABEL: Record<FounderStatus, string> = { pending: 'Waiting', approved: 'Approved', rejected: 'Turned down', withdrawn: 'Left' }
const TONE: Record<FounderStatus, string | undefined> = { pending: 'yellow', approved: 'green', rejected: undefined, withdrawn: undefined }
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
    <section id="founders" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Founders</h2>
        {seats && setUp && <p>{seats.taken} of {seats.seats} approved, {waiting} waiting</p>}
      </header>
      <p className="q-sub">
        Once you approve a store, it shows on the website as a real reference, the number of free seats drops and the owner gets
        {seats?.perkMonths ? ` ${seats.perkMonths} months of free hosting for it, once.` : ' no free hosting (it is set to 0).'} Everyone here agreed that their store may be shown.
      </p>
      {error && <p role="alert" className="q-note" data-c="warn">{error}</p>}
      {!setUp && <p className="q-note">Run <code>supabase/migration-founders.sql</code> first. Until then nobody can apply.</p>}
      {setUp && rows && rows.length === 0 && <p className="am-none">Nobody has applied yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="am-list">
          {rows.map((r) => {
            const d = drafts[r.id] ?? {}
            const dirty = (d.name !== undefined && d.name !== r.store_name) || (d.text !== undefined && d.text !== r.public_text)
            const locked = busy === r.id || r.status === 'withdrawn'
            return (
              <li key={r.id} data-tall>
                <div className="am-head">
                  <b>{r.store_name}</b>
                  <span className="q-tag" data-c={TONE[r.status]}>{LABEL[r.status]}</span>
                  {r.store_url && <a href={r.store_url} target="_blank" rel="noopener noreferrer" className="q-link">{r.store_url.replace(/^https:\/\//, '')}</a>}
                  <small>{when(r.created_at)}{r.perk_granted_at && r.hosting_until ? `, free hosting until ${day(r.hosting_until)}` : ''}</small>
                </div>
                {r.note && <p>{r.note}</p>}
                <div className="am-form">
                  <input aria-label="Name shown" value={d.name ?? r.store_name} disabled={locked} maxLength={60}
                    onChange={(e) => setDrafts((x) => ({ ...x, [r.id]: { ...x[r.id], name: e.target.value } }))} className="q-in" data-w="s" />
                  <input aria-label="Sentence shown" value={d.text ?? r.public_text} disabled={locked} maxLength={160}
                    onChange={(e) => setDrafts((x) => ({ ...x, [r.id]: { ...x[r.id], text: e.target.value } }))} className="q-in" />
                  <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked || !dirty} onClick={() => save(r.id, { name: d.name, text: d.text })}>Save the words</button>
                </div>
                {r.status !== 'withdrawn' && (
                  <div className="am-acts">
                    {r.status !== 'approved' && (
                      <button type="button" className="q-btn q-btn-s" disabled={locked || !!seats?.full} onClick={() => save(r.id, { status: 'approved' })}>Approve</button>
                    )}
                    {r.status === 'approved' && !r.perk_granted_at && (seats?.perkMonths ?? 0) > 0 && (
                      <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'approved' })}>Give the free hosting again</button>
                    )}
                    {r.status !== 'rejected' && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'rejected' })}>Turn down</button>}
                    {r.status !== 'pending' && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={locked} onClick={() => save(r.id, { status: 'pending' })}>Back to waiting</button>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
