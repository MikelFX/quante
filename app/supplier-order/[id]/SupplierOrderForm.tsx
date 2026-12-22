'use client'

// The supplier's form on /supplier-order/<id> (CLAUDE.md §13r): tracking number, or why it can't ship.

import { useState } from 'react'

export function SupplierOrderForm({ id, token }: { id: string; token: string }) {
  const [mode, setMode] = useState<'ship' | 'cannot'>('ship')
  const [code, setCode] = useState('')
  const [carrier, setCarrier] = useState('')
  const [url, setUrl] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const body = mode === 'ship' ? { t: token, trackingCode: code, carrier, trackingUrl: url } : { t: token, action: 'cannot', reason }
    const res = await fetch(`/api/supplier-orders/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => null)
    setBusy(false)
    if (!res.ok) { setError(data?.error ?? 'Nepodařilo se uložit.'); return }
    setDone(mode === 'ship' ? 'Uloženo. Zákazník dostane odkaz na sledování zásilky.' : 'Uloženo. Obchodník dostal zprávu.')
  }

  if (done) return <p className="so-ok">{done}</p>

  return (
    <form onSubmit={submit} className="so-form">
      {mode === 'ship' ? (
        <>
          <label>Číslo zásilky
            <input value={code} onChange={(e) => setCode(e.target.value)} required minLength={4} maxLength={80} autoComplete="off" />
          </label>
          <label>Dopravce (nepovinné)
            <input value={carrier} onChange={(e) => setCarrier(e.target.value)} maxLength={60} placeholder="PPL, Zásilkovna, DPD…" />
          </label>
          <label>Odkaz na sledování (nepovinné)
            <input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} placeholder="https://" inputMode="url" />
          </label>
        </>
      ) : (
        <label>Proč zboží nemůžete odeslat?
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={500} />
        </label>
      )}
      {error && <p className="so-err">{error}</p>}
      <div className="so-act">
        <button type="submit" disabled={busy}>{busy ? 'Ukládám…' : mode === 'ship' ? 'Odesláno' : 'Odeslat zprávu'}</button>
        <button type="button" onClick={() => { setMode(mode === 'ship' ? 'cannot' : 'ship'); setError(null) }}>
          {mode === 'ship' ? 'Nemůžeme odeslat' : 'Zpět, zadat číslo zásilky'}
        </button>
      </div>
    </form>
  )
}
