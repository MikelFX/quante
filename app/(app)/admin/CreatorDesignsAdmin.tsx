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

const TONE: Record<string, string | undefined> = { pending: 'yellow', approved: 'green' }
const LABEL: Record<string, string> = { pending: 'Waiting', approved: 'Public', rejected: 'Turned down', removed: 'Removed', withdrawn: 'Withdrawn' }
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
    <section id="designs" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Creator, design library</h2>
        {data?.ready && <p>{items.filter((i) => i.waiting).length} waiting, {items.filter((i) => i.reports.length).length} reported, {items.filter((i) => i.status === 'approved').length} public</p>}
      </header>
      <p className="q-sub">
        Approve only the author&apos;s own graphics: no other brands, no known characters, no real people, no invented results. What you write in the note is shown to the author.
      </p>
      {error && <p role="alert" className="q-note" data-c="warn">{error}</p>}
      {data && !data.ready && <p className="q-note">Run <code>supabase/migration-creator-designs.sql</code> first. Until then nobody can offer a design.</p>}
      {data?.ready && shown.length === 0 && <p className="am-none">Nothing is waiting.</p>}
      {shown.length > 0 && (
        <ul className="am-list">
          {shown.map((i) => {
            const s = i.waiting ?? i.current
            const off = busy === i.id
            return (
              <li key={i.id} className="am-design">
                {s && <KitPreview kit={s.kit} assets={i.assets} canvas={canvasOf('reel')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(i.id, s.kit)} play label={s.name} />}
                <div>
                  <div className="am-head">
                    <b>{s?.name ?? i.name}</b>
                    <span className="q-tag" data-c={i.waiting ? 'yellow' : TONE[i.status]}>{i.waiting ? (i.current ? 'Change waiting' : 'Waiting') : LABEL[i.status]}</span>
                    <small>by {i.author}, {i.waiting ? price(i.waiting.priceType, i.waiting.price) : price(i.priceType, i.price)}, {day(i.updatedAt)}, {i.gets} got it, used {i.uses}×</small>
                  </div>
                  {s?.description && <p>{s.description}</p>}
                  {s?.style && <p>Style: {s.style}</p>}
                  {i.reports.map((r, k) => <p key={k} data-err>Reported {day(r.at)} ({r.reason}){r.note ? `: ${r.note}` : ''}</p>)}
                  {i.note && <p>Last note: {i.note}</p>}
                  {i.status !== 'removed' && (
                    <>
                      <div className="am-form">
                        <input aria-label="Note for the author" placeholder="Note for the author (reason)" maxLength={300} value={notes[i.id] ?? ''} disabled={off} onChange={(e) => setNotes((n) => ({ ...n, [i.id]: e.target.value }))} className="q-in" />
                      </div>
                      <div className="am-acts">
                        {i.waiting && <button type="button" className="q-btn q-btn-s" disabled={off} onClick={() => decide(i, 'approve')}>Approve</button>}
                        {i.waiting && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={off} onClick={() => decide(i, 'reject')}>Turn down</button>}
                        {i.reports.length > 0 && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={off} onClick={() => decide(i, 'dismiss')}>Close reports</button>}
                        {i.current && <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={off} onClick={() => decide(i, 'remove')}>Remove from the library</button>}
                      </div>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {items.length > urgent.length && <div className="am-acts"><button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => setAll(!all)}>{all ? 'Only what needs me' : `Show all ${items.length}`}</button></div>}
    </section>
  )
}
