'use client'

// Admin → Audits (/api/admin/audit): free-audit requests from the slide-in panel on both hosts.
// The owner opens the site, builds the sample through Qscan → Quante, replies from their mailbox
// and marks the request here. Nothing here e-mails anyone or spends credits.

import { useEffect, useState } from 'react'
import { AUDIT_STATUSES, auditHost, type AuditStatus } from '@/lib/assetra/audit'

const mono = 'var(--q-mono)'

interface Row {
  id: string; created_at: string; url: string; email: string; lang: 'cs' | 'en'; host: string; page: string
  status: AuditStatus; sample_url: string | null; sent_at: string | null; note: string; notified_at: string | null
}

const LABEL: Record<AuditStatus, string> = { new: 'New', building: 'Building', sent: 'Sent', declined: 'Declined', spam: 'Spam' }
const COLOR: Record<AuditStatus, string> = {
  new: 'var(--q-acc)', building: 'var(--q-warn)', sent: 'var(--q-ok)', declined: 'var(--q-fg3)', spam: 'var(--q-fg4)',
}
const box: React.CSSProperties = { borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden' }
const small: React.CSSProperties = { fontSize: 11, fontFamily: mono, color: 'var(--q-fg4)' }
const link: React.CSSProperties = { color: 'var(--q-fg)', textDecoration: 'underline', textUnderlineOffset: 3 }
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
    <section style={{ marginBottom: '2.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
        <h1 style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-.02em', margin: 0 }}>Free audits</h1>
        <span style={small}>{rows ? `${open} open · ${rows.length} total` : '…'}</span>
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--q-fg3)', margin: '0 0 12px' }}>
        Requests from the „Audit zdarma“ panel on assetradigital.agency and quantecode.com. Open the site in Qscan to build the sample, reply to the notification e-mail with the link, then mark it sent.
      </p>
      {error && <p role="alert" style={{ fontSize: 12.5, color: 'var(--q-warn-text, var(--q-warn))', margin: '0 0 10px' }}>{error}</p>}
      {!setUp && (
        <p style={{ fontSize: 12.5, color: 'var(--q-fg3)' }}>
          Not set up yet: run <code style={{ fontFamily: mono }}>supabase/migration-audit-requests.sql</code>. Until then every request still arrives by e-mail.
        </p>
      )}
      {setUp && rows && rows.length === 0 && <p style={{ fontSize: 12.5, color: 'var(--q-fg4)' }}>No requests yet.</p>}
      {rows && rows.length > 0 && (
        <div style={box}>
          {rows.map((r) => (
            <div key={r.id} style={{ display: 'grid', gap: 8, padding: '12px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ width: 7, height: 7, background: COLOR[r.status], flex: 'none' }} aria-hidden="true" />
                <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ ...link, fontWeight: 600, fontSize: 13.5 }}>{auditHost(r.url)}</a>
                <a href={`mailto:${r.email}`} style={{ ...link, fontSize: 12.5, color: 'var(--q-fg2)' }}>{r.email}</a>
                <span style={{ ...small, marginLeft: 'auto' }}>{when(r.created_at)} · {r.lang.toUpperCase()} · {r.host || '—'}{r.page}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  value={r.status}
                  disabled={busy === r.id}
                  onChange={(e) => save(r.id, { status: e.target.value as AuditStatus })}
                  style={{ fontSize: 12, padding: '5px 8px', borderRadius: 8, background: 'transparent', color: 'var(--q-fg)', border: '1px solid rgb(var(--q-ink-rgb) / .12)' }}
                  aria-label="Status"
                >
                  {AUDIT_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                </select>
                <a href={`/qscan?url=${encodeURIComponent(r.url)}`} style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-acc-text, var(--q-acc))', textDecoration: 'none' }}>Open in Qscan →</a>
                <input
                  type="url"
                  placeholder="https:// link to the sample"
                  value={drafts[r.id] ?? r.sample_url ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                  style={{ flex: '1 1 200px', minWidth: 0, fontSize: 12, padding: '6px 9px', borderRadius: 8, background: 'transparent', color: 'var(--q-fg)', border: '1px solid rgb(var(--q-ink-rgb) / .12)' }}
                />
                <button
                  type="button"
                  disabled={busy === r.id || (drafts[r.id] ?? r.sample_url ?? '') === (r.sample_url ?? '')}
                  onClick={() => save(r.id, { sampleUrl: (drafts[r.id] ?? '').trim() || null })}
                  style={{ fontSize: 12, padding: '6px 12px', borderRadius: 8, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'none', color: 'var(--q-fg2)', cursor: 'pointer' }}
                >
                  Save link
                </button>
                {!r.notified_at && <span style={{ ...small, color: 'var(--q-warn)' }}>e-mail not delivered</span>}
                {r.sent_at && <span style={small}>sent {when(r.sent_at)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
