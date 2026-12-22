'use client'

// Admin → Sandbox (/api/admin/qbox): who asked for access (qbox_waitlist), one click to
// invite, and the invited members with their keys and usage this month. Pause / resume / remove
// only stop new API calls; nothing here spends credits or starts sandboxes.

import { useEffect, useState } from 'react'
import { QboxServicesAdmin } from './QboxServicesAdmin'

interface Request { userId: string; email: string | null; useCase: string | null; requestedAt: string; invited: boolean }
interface Member {
  userId: string; email: string | null; invitedAt: string; paused: boolean
  maxConcurrent: number; monthlyMinutes: number; keys: number; lastUsed: string | null
  sandboxesThisMonth: number; running: number; minutesThisMonth: number
}
interface Data { setUp: boolean; requests: Request[]; members: Member[] }

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'never')

export function QboxAdmin() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [manualId, setManualId] = useState('')

  useEffect(() => {
    let off = false
    fetch('/api/admin/qbox', { cache: 'no-store' })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (off) return
        if (!res.ok || !body) setError(body?.error ?? `Could not load (${res.status}).`)
        else setData(body as Data)
      })
      .catch(() => { if (!off) setError('Could not load.') })
    return () => { off = true }
  }, [tick])

  async function act(userId: string, action: 'invite' | 'pause' | 'resume' | 'remove') {
    if (action === 'remove' && !window.confirm('Remove this person? Their keys stop working.')) return
    setBusy(userId + action); setError(null)
    const res = await fetch('/api/admin/qbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, action }) })
    const body = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok) { setError(body?.error ?? 'Could not save.'); return }
    if (action === 'invite') setManualId('')
    setTick((t) => t + 1)
  }

  const waiting = data?.requests.filter((r) => !r.invited) ?? []

  return (
    <section id="sandbox" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Sandbox</h2>
        {data?.setUp && <p>{waiting.length} waiting, {data.members.length} invited</p>}
      </header>
      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      {data && !data.setUp && <p className="q-note">Run <code>supabase/migration-qbox-beta.sql</code> first.</p>}

      {data?.setUp && (
        <>
          <h3 className="q-h3">Asked to get in</h3>
          {waiting.length === 0 ? <p className="am-none">Nobody is waiting.</p> : (
            <ul className="am-list">
              {waiting.map((r) => (
                <li key={r.userId}>
                  <div>
                    <div className="am-head"><b>{r.email ?? r.userId}</b><small>{day(r.requestedAt)}</small></div>
                    {r.useCase && <p>{r.useCase}</p>}
                  </div>
                  <div className="am-acts">
                    <button type="button" className="q-btn q-btn-s" disabled={!!busy} onClick={() => void act(r.userId, 'invite')}>{busy === r.userId + 'invite' ? 'Inviting…' : 'Invite'}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h3 className="q-h3">Invited</h3>
          {data.members.length === 0 ? <p className="am-none">No one yet.</p> : (
            <ul className="am-list">
              {data.members.map((m) => (
                <li key={m.userId}>
                  <div>
                    <div className="am-head"><b>{m.email ?? m.userId}</b>{m.paused && <span className="q-tag" data-c="yellow">Paused</span>}{m.running > 0 && <span className="q-tag" data-c="green">{m.running} running</span>}</div>
                    <p>
                      {m.minutesThisMonth} of {m.monthlyMinutes} minutes and {m.sandboxesThisMonth} sandboxes this month. {m.keys} {m.keys === 1 ? 'key' : 'keys'}, last used {day(m.lastUsed)}. Invited {day(m.invitedAt)}.
                    </p>
                  </div>
                  <div className="am-acts">
                    <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => void act(m.userId, m.paused ? 'resume' : 'pause')}>{m.paused ? 'Resume' : 'Pause'}</button>
                    <button type="button" className="q-btn q-btn-gl q-btn-s" disabled={!!busy} onClick={() => void act(m.userId, 'remove')}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form className="am-form" onSubmit={(e) => { e.preventDefault(); if (manualId.trim()) void act(manualId.trim(), 'invite') }}>
            <label className="q-field">Invite somebody by their account ID
              <input value={manualId} onChange={(e) => setManualId(e.currentTarget.value)} placeholder="user_…" className="q-in" />
            </label>
            <button type="submit" className="q-btn q-btn-gl q-btn-s" disabled={!!busy || !manualId.trim()}>Invite</button>
          </form>

          <QboxServicesAdmin />
        </>
      )}
    </section>
  )
}
