'use client'

// Admin → Audits (/api/admin/audit): free-audit requests from the slide-in panel on both hosts.
// The owner opens the site, builds the sample with Import a store, replies from their mailbox
// and marks the request here. Nothing here e-mails anyone or spends credits.

import { useEffect, useState } from 'react'
import { AUDIT_STATUSES, auditHost, type AuditStatus } from '@/lib/assetra/audit'

interface Row {
  id: string; created_at: string; url: string; email: string; lang: 'cs' | 'en'; host: string; page: string
  status: AuditStatus; sample_url: string | null; sent_at: string | null; note: string; notified_at: string | null
}

const LABEL: Record<AuditStatus, string> = { new: 'New', building: 'Working on it', sent: 'Sent', declined: 'Turned down', spam: 'Spam' }
const TONE: Partial<Record<AuditStatus, string>> = { new: 'yellow', building: 'blue', sent: 'green' }
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function AuditAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [setUp, setSetUp] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  useEffect(() => {
    let off = false
    fetch('/api/admin/audit', { cache: 'no-store' })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (off) return
        if (!res.ok || !body) { setError(body?.error ?? `Could not load (${res.status}).`); return }
        setSetUp(body.setUp)
        setRows(body.requests as Row[])
      })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [])

  async function save(id: string, patch: { status?: AuditStatus; sampleUrl?: string | null }) {
    setBusy(id); setError(null)
    const res = await fetch('/api/admin/audit', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...patch }) })
    const body = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok) { setError(body?.error ?? 'Could not save.'); return }
    setRows((r) => (r ?? []).map((x) => (x.id === id ? (body.request as Row) : x)))
  }

  const open = (rows ?? []).filter((r) => r.status === 'new' || r.status === 'building').length

  return (
    <section id="audits" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Free audits</h2>
        {rows && <p>{open} open, {rows.length} in all</p>}
      </header>
      <p className="q-sub">People who asked for a free audit. Open their store in Import to build a sample, answer their e-mail with the link, then mark it as sent.</p>
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {!setUp && <p className="q-note">Run <code>supabase/migration-audit-requests.sql</code> first. Until then every request still comes by e-mail.</p>}
      {setUp && rows && rows.length === 0 && <p className="am-none">Nobody has asked yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="am-list">
          {rows.map((r) => (
            <li key={r.id} data-tall>
              <div className="am-head">
                <b><a href={r.url} target="_blank" rel="noopener noreferrer" className="q-link">{auditHost(r.url)}</a></b>
                <span className="q-tag" data-c={TONE[r.status]}>{LABEL[r.status]}</span>
                {!r.notified_at && <span className="q-tag" data-c="red">E-mail did not arrive</span>}
                <a href={`mailto:${r.email}`} className="q-link">{r.email}</a>
                <small>{when(r.created_at)}, {r.lang === 'cs' ? 'Czech' : 'English'}, {r.host}{r.page}{r.sent_at ? `, sent ${when(r.sent_at)}` : ''}</small>
              </div>
              <div className="am-form">
                <select value={r.status} disabled={busy === r.id} onChange={(e) => save(r.id, { status: e.target.value as AuditStatus })} className="q-in" data-w="s" aria-label="Status">
                  {AUDIT_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                </select>
                <input
                  type="url"
                  placeholder="Link to the sample"
                  aria-label="Link to the sample"
                  value={drafts[r.id] ?? r.sample_url ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                  className="q-in"
                />
                <button
                  type="button"
                  disabled={busy === r.id || (drafts[r.id] ?? r.sample_url ?? '') === (r.sample_url ?? '')}
                  onClick={() => save(r.id, { sampleUrl: (drafts[r.id] ?? '').trim() || null })}
                  className="q-btn q-btn-gl q-btn-s"
                >
                  Save the link
                </button>
                <a href={`/qscan?url=${encodeURIComponent(r.url)}`} className="q-btn q-btn-gl q-btn-s">Open in Import</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
