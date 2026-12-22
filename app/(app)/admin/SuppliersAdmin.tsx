'use client'

// Admin → Suppliers (/api/admin/suppliers, CLAUDE.md §13r): add a dropship partner (feed address,
// order e-mail, how the wholesale price is read), import its feed now, pause / resume it.

import { useEffect, useState } from 'react'

interface Row {
  id: string; slug: string; name: string; status: 'active' | 'paused'; feed_url: string; feed_format: string
  wholesale_field: string | null; wholesale_discount_pct: number | null; currency: string; order_email: string
  dispatch_days: number; ships_to: string[]; note: string | null; product_count: number
  last_import_at: string | null; last_import_error: string | null; linked: number
}

const EMPTY = { id: '', name: '', slug: '', feedUrl: '', feedFormat: 'auto', wholesaleField: '', wholesaleDiscountPct: '', currency: 'CZK', orderEmail: '', dispatchDays: '2', shipsTo: 'CZ', note: '' }
type Form = typeof EMPTY

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never')

export function SuppliersAdmin() {
  const [data, setData] = useState<{ setUp: boolean; suppliers: Row[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let off = false
    fetch('/api/admin/suppliers', { cache: 'no-store' })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (off) return
        if (!res.ok || !body) setError(body?.error ?? `Could not load (${res.status}).`)
        else setData(body)
      })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [tick])

  async function post(payload: Record<string, unknown>, key: string): Promise<Record<string, unknown> | null> {
    setBusy(key); setError(null); setNote(null)
    const res = await fetch('/api/admin/suppliers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const body = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok) { setError(body?.error ?? 'Failed.'); return null }
    return body
  }

  async function save() {
    if (!form) return
    const r = await post({ action: 'save', ...form, id: form.id || undefined }, 'save')
    if (r) { setForm(null); setTick((t) => t + 1) }
  }

  async function runImport(id: string) {
    const r = await post({ action: 'import', id }, id + 'import')
    if (r) {
      setNote(r.ok ? `${r.imported} products loaded. ${r.skipped} left out, ${r.gone} no longer in the feed, ${r.linkedUpdated} updated in stores.` : `The feed did not load: ${r.error}`)
      setTick((t) => t + 1)
    }
  }

  async function addDemo() {
    const r = await post({ action: 'demo' }, 'demo')
    if (r) {
      setNote(r.ok
        ? `The demo is ready with ${r.imported} products. Only you see it in the Studio under Products, Catalog. Its orders go to ${r.orderEmail}.`
        : `The demo is saved, but its products did not load: ${r.error}`)
      setTick((t) => t + 1)
    }
  }

  const edit = (s: Row) => setForm({
    id: s.id, name: s.name, slug: s.slug, feedUrl: s.feed_url, feedFormat: s.feed_format, wholesaleField: s.wholesale_field ?? '',
    wholesaleDiscountPct: s.wholesale_discount_pct === null ? '' : String(s.wholesale_discount_pct), currency: s.currency,
    orderEmail: s.order_email, dispatchDays: String(s.dispatch_days), shipsTo: s.ships_to.join(', '), note: s.note ?? '',
  })

  const field = (key: keyof Form, label: string, hint?: string) => (
    <label className="q-field">
      {label}
      {key === 'feedFormat' ? (
        <select className="q-in" value={form![key]} onChange={(e) => setForm({ ...form!, [key]: e.target.value })}>
          <option value="auto">Find out by itself</option><option value="heureka">Heureka or Zboží XML</option><option value="google">Google Merchant XML</option><option value="csv">CSV</option>
        </select>
      ) : (
        <input className="q-in" value={form![key]} onChange={(e) => setForm({ ...form!, [key]: e.target.value })} />
      )}
      {hint && <small>{hint}</small>}
    </label>
  )

  return (
    <section id="suppliers" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Suppliers</h2>
        {data?.setUp && !form && (
          <>
            <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={busy === 'demo'} onClick={addDemo} title="Made-up products to try the whole way. Only you see them, orders go to your own e-mail.">
              {busy === 'demo' ? 'Loading…' : data.suppliers.some((s) => s.slug === 'demo') ? 'Refresh the demo' : 'Add a demo'}
            </button>
            <button type="button" className="q-btn q-btn-s" onClick={() => setForm({ ...EMPTY })}>Add a supplier</button>
          </>
        )}
      </header>
      <p className="q-sub">Their products are what merchants pick from in the catalog. Paid orders go to the supplier by e-mail.</p>
      {data && !data.setUp && <p className="q-note">Run <code>supabase/migration-supplier-catalog.sql</code> first.</p>}
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {note && <p role="status" className="q-note" data-c="ok">{note}</p>}

      {form && (
        <div className="am-new">
          {field('name', 'Name')}
          {field('slug', 'Short name', 'Leave it empty and we make one')}
          {field('feedUrl', 'Address of their feed', 'With its access key, if it has one')}
          {field('feedFormat', 'Format')}
          {field('wholesaleField', 'Where the wholesale price is', 'The tag or column. Empty means the usual names.')}
          {field('wholesaleDiscountPct', 'Or how much off retail, %', 'Used when the feed has no wholesale price')}
          {field('orderEmail', 'E-mail for orders', 'Paid orders go here')}
          {field('currency', 'Currency')}
          {field('dispatchDays', 'Days to send it')}
          {field('shipsTo', 'Sends to', 'Country codes, for example CZ, SK')}
          {field('note', 'Your note')}
          <div className="am-acts">
            <button type="button" className="q-btn q-btn-s" disabled={busy === 'save'} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
            <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}

      {data?.setUp && data.suppliers.length === 0 && <p className="am-none">No suppliers yet.</p>}
      {data?.setUp && data.suppliers.length > 0 && (
        <ul className="am-list">
          {data.suppliers.map((s) => (
            <li key={s.id}>
              <div>
                <div className="am-head">
                  <b>{s.name}</b>
                  {s.slug === 'demo' && <span className="q-tag" data-c="lilac">Demo, only you see it</span>}
                  {s.status === 'paused' && <span className="q-tag" data-c="yellow">Paused</span>}
                </div>
                <p>{s.product_count} products in {s.currency}, {s.linked} of them in stores. Loaded {when(s.last_import_at)}. Orders go to {s.order_email}.</p>
                {s.last_import_error && <p data-err>{s.last_import_error}</p>}
              </div>
              <div className="am-acts">
                <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => runImport(s.id)}>{busy === s.id + 'import' ? 'Loading…' : 'Load now'}</button>
                <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => edit(s)}>Edit</button>
                <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => post({ action: s.status === 'paused' ? 'resume' : 'pause', id: s.id }, s.id).then((r) => r && setTick((t) => t + 1))}>
                  {s.status === 'paused' ? 'Resume' : 'Pause'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
