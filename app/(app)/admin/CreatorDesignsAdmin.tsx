'use client'

// Admin → Designs (/api/admin/creator-designs, CLAUDE.md §13zzd): what people want to offer in the
// design library of the Content Creator. The operator sees each design live, exactly as a buyer
// would, and approves it, turns it down with a reason, or takes it out of the library (payments on
// their way stop, one-time prices go back to the buyers). Reports from users are listed with it.

import { useEffect, useState } from 'react'
import { KitPreview } from '@/app/creator/KitPreview'
import { designCopy } from '@/app/creator/copy-design'
import { SAMPLE_SECONDS, sampleTexts } from '@/app/creator/sample-words'
import { backdropFor, canvasOf } from '@/app/creator/samples'
import type { AdminListing } from '@/lib/creator/library'

const mono = 'var(--q-mono)'
const COLOR: Record<string, string> = { pending: 'var(--q-warn)', approved: 'var(--q-ok)', rejected: 'var(--q-fg3)', removed: 'var(--q-fg4)', withdrawn: 'var(--q-fg4)' }
const small: React.CSSProperties = { fontSize: 11, fontFamily: mono, color: 'var(--q-fg4)' }
const text: React.CSSProperties = { fontSize: 12.5, color: 'var(--q-fg3)', margin: 0, overflowWrap: 'anywhere' }
const btn: React.CSSProperties = { fontSize: 12, padding: '6px 12px', border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'none', color: 'var(--q-fg2)', cursor: 'pointer' }
const day = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const price = (type: string, credits: number) => (type === 'free' ? 'free' : `${credits} credits ${type === 'one_time' ? 'one-time' : 'per use'}`)
const texts = sampleTexts(designCopy('en'))

type Op = 'approve' | 'reject' | 'remove' | 'dismiss'
type State = { items: AdminListing[]; ready: boolean }

export function CreatorDesignsAdmin() {
  const [data, setData] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [all, setAll] = useState(false)

  useEffect(() => {
    let off = false
    fetch('/api/admin/creator-designs', { cache: 'no-store' })
      .then(async (res) => ({ ok: res.ok, body: await res.json().catch(() => null) }))
      .then(({ ok, body }) => { if (!off) { if (ok && body) setData(body as State); else setError(body?.error ?? 'Could not load.') } })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [])

  async function decide(item: AdminListing, op: Op) {
    if (op === 'remove' && !confirm(`Take „${item.name}“ out of the library for good? One-time prices go back to the buyers.`)) return
    setBusy(item.id); setError(null)
    const res = await fetch('/api/admin/creator-designs', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, op, note: notes[item.id] ?? '' }) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(null)
    if (!res?.ok || !body) { setError(body?.error ?? 'Could not save.'); return }
    setData(body as State)
    setNotes((n) => ({ ...n, [item.id]: '' }))
  }

  const items = data?.items ?? []
  const urgent = items.filter((i) => i.waiting || i.reports.length)
  const shown = all ? items : urgent
  return (
    <section style={{ marginBottom: '2.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
        <h1 style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-.02em', margin: 0 }}>Content Creator · design library</h1>
        <span style={small}>{data ? `${items.filter((i) => i.waiting).length} waiting · ${items.filter((i) => i.reports.length).length} reported · ${items.filter((i) => i.status === 'approved').length} public` : '…'}</span>
      </div>
      <p style={{ ...text, marginBottom: 12 }}>
        Approve only the author&apos;s own graphics: no other brands, no known characters, no real people, no invented results. What you write in the note is shown to the author.
      </p>
      {error && <p role="alert" style={{ ...text, color: 'var(--q-warn-text, var(--q-warn))', marginBottom: 10 }}>{error}</p>}
      {data && !data.ready && <p style={text}>Not set up yet: run <code style={{ fontFamily: mono }}>supabase/migration-creator-designs.sql</code>. Until then nobody can offer a design.</p>}
      {data?.ready && shown.length === 0 && <p style={{ ...text, color: 'var(--q-fg4)' }}>Nothing is waiting.</p>}
      {shown.length > 0 && (
        <div style={{ border: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
          {shown.map((i) => {
            const s = i.waiting ?? i.current
            const off = busy === i.id
            return (
              <div key={i.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 14, padding: 14, borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)' }}>
                {s && <div style={{ width: 150, flex: 'none' }}><KitPreview kit={s.kit} assets={i.assets} canvas={canvasOf('reel')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(i.id, s.kit)} play label={s.name} /></div>}
                <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px' }}>
                    <span style={{ width: 7, height: 7, background: i.waiting ? 'var(--q-warn)' : COLOR[i.status], flex: 'none' }} aria-hidden="true" />
                    <b style={{ fontSize: 13.5 }}>{s?.name ?? i.name}</b>
                    <span style={text}>by {i.author} · {i.waiting ? price(i.waiting.priceType, i.waiting.price) : price(i.priceType, i.price)}</span>
                    <span style={{ ...small, marginLeft: 'auto' }}>{i.waiting ? (i.current ? 'change waiting' : 'waiting') : i.status} · {day(i.updatedAt)} · {i.gets} got · {i.uses} uses</span>
                  </div>
                  {s?.description && <p style={text}>{s.description}</p>}
                  {s?.style && <p style={text}>Style: {s.style}</p>}
                  {i.reports.map((r, k) => <p key={k} style={{ ...text, color: 'var(--q-warn-text, var(--q-warn))' }}>Reported {day(r.at)} ({r.reason}){r.note ? `: ${r.note}` : ''}</p>)}
                  {i.note && <p style={text}>Last note: {i.note}</p>}
                  {i.status !== 'removed' && (
                    <>
                      <input aria-label="Note for the author" placeholder="Note for the author (reason)" maxLength={300} value={notes[i.id] ?? ''} disabled={off} onChange={(e) => setNotes((n) => ({ ...n, [i.id]: e.target.value }))}
                        style={{ minWidth: 0, fontSize: 12, padding: '6px 9px', background: 'transparent', color: 'var(--q-fg)', border: '1px solid rgb(var(--q-ink-rgb) / .12)' }} />
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {i.waiting && <button type="button" style={{ ...btn, color: 'var(--q-ok)' }} disabled={off} onClick={() => decide(i, 'approve')}>Approve</button>}
                        {i.waiting && <button type="button" style={btn} disabled={off} onClick={() => decide(i, 'reject')}>Reject</button>}
                        {i.reports.length > 0 && <button type="button" style={btn} disabled={off} onClick={() => decide(i, 'dismiss')}>Close reports</button>}
                        {i.current && <button type="button" style={btn} disabled={off} onClick={() => decide(i, 'remove')}>Remove from the library</button>}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {items.length > urgent.length && <button type="button" style={{ ...btn, marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Only what needs me' : `Show all ${items.length}`}</button>}
    </section>
  )
}
