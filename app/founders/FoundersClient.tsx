'use client'

// /founders (CLAUDE.md §13zza). Public: what a founder gets, the terms and the real seats left (GET
// /api/founders). Signed in: apply with one of your stores that is live on Q-LIVE (a sentence for the
// homepage + the consent to be shown), see the state, leave the program. Nothing here spends credits.

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useUser } from '@clerk/nextjs'
import { Check, Loader2 } from 'lucide-react'
import { QuanteTopNav } from '@/components/public/QuanteTopNav'
import { SiteFooter } from '@/components/SiteFooter'
import { FOUNDER_COPY } from '@/lib/founders/copy'
import { LIMITS, type FounderStatus } from '@/lib/founders/model'
import { quanteHref } from '@/lib/domains'
import { NUMBER_LOCALE, type SiteLang } from '@/lib/site-lang'
import { HranaLight } from '../(site)/_components/HranaLight'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'
import '../qbox/qbox.css'
import './founders.css'

interface Application { id: string; store_name: string; store_url: string | null; public_text: string; status: FounderStatus; hosting_until: string | null; perk_granted_at: string | null }
interface State {
  setUp: boolean
  signedIn: boolean
  seats: number
  taken: number
  left: number
  full: boolean
  perkMonths: number
  application?: Application | null
  stores?: Array<{ id: string; name: string; url: string }>
}

export function FoundersClient({ locale }: { locale: SiteLang }) {
  const c = FOUNDER_COPY[locale]
  const { isSignedIn, isLoaded } = useUser()
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [again, setAgain] = useState(false)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!isLoaded) return
    let off = false
    fetch('/api/founders', { cache: 'no-store' })
      .then(async (res) => ({ res, data: await res.json().catch(() => null) }))
      .then(({ res, data }) => {
        if (off) return
        if (!res.ok || !data) { setError(c.errors.network); return }
        setState(data as State)
        const stores = (data as State).stores ?? []
        if (stores.length === 1) setProjectId(stores[0].id)
      })
      .catch(() => { if (!off) setError(c.errors.network) })
    return () => { off = true }
  }, [isLoaded, isSignedIn, tick, c])

  const why = (code: unknown) => (typeof code === 'string' && c.errors[code]) || c.errors.save_failed

  async function apply(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/founders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, text, note, consent }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) { setError(why(data?.error)); if (data?.error === 'full') reload(); return }
      setAgain(false); setText(''); setNote(''); setConsent(false)
      reload()
    } catch { setError(c.errors.network) } finally { setBusy(false) }
  }

  async function withdraw() {
    if (busy || !window.confirm(c.withdrawSure)) return
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/founders', { method: 'DELETE' })
      const data = await res.json().catch(() => null)
      if (!res.ok) { setError(why(data?.error)); return }
      reload()
    } catch { setError(c.errors.network) } finally { setBusy(false) }
  }

  const signIn = () => { window.location.href = `/login?redirect_url=${encodeURIComponent(`/founders${locale === 'cs' ? '' : `?lang=${locale}`}`)}` }
  const app = state?.application ?? null
  const closedApp = app && (app.status === 'rejected' || app.status === 'withdrawn')
  const showForm = !!state?.setUp && !!isSignedIn && !state.full && (!app || (closedApp && again))
  const loading = !isLoaded || (!state && !error)
  const perk = state?.perkMonths ?? 0
  const seats = state?.seats ?? 20

  return (
    <div className="ad hr qz-root" lang={locale}>
    <div className="ad-q hq qnt-public qp-dark qz qb fdp" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <HranaLight />
      <QuanteTopNav locale={locale} />

      <main style={{ flex: 1, padding: '0 1.25rem', width: '100%' }}>
        <header className="qz-hero">
          <p className="qb-eyebrow"><span className="qb-dot" aria-hidden="true" />{c.lbl}</p>
          <h1 className="qz-h1">{c.pageTitle(seats)}</h1>
          <p className="qz-sub qb-sub">{c.pageSub(perk)}</p>
        </header>

        <section className="qb-wrap" aria-live="polite">
          {state?.setUp && (
            <div className="qb-card glass fdp-seats">
              <p className="fdp-left">
                {state.full ? c.full(state.seats) : <><b aria-hidden="true">{state.left}</b><span>{c.left(state.left, state.seats)}</span></>}
              </p>
              <ol className="fdp-grid" role="img" aria-label={c.seatsAria(state.taken, state.seats)}>
                {Array.from({ length: state.seats }, (_, i) => <li key={i} data-taken={i < state.taken ? '' : undefined} />)}
              </ol>
            </div>
          )}

          <div className="fdp-two">
            <div className="qb-card glass">
              <h2>{c.get}</h2>
              <ul className="fdp-list">{c.gets(perk).map((g) => <li key={g}><Check aria-hidden="true" />{g}</li>)}</ul>
            </div>
            <div className="qb-card glass">
              <h2>{c.rules}</h2>
              <ul className="fdp-list">{c.ruleList.map((g) => <li key={g}><Check aria-hidden="true" />{g}</li>)}</ul>
            </div>
          </div>

          {loading && <p className="qb-muted"><Loader2 className="qb-spin" aria-hidden="true" /> {c.loading}</p>}
          {error && <p role="alert" className="fdp-err">{error}</p>}
          {state && !state.setUp && <p className="qb-muted">{c.notOpen}</p>}
          {state?.setUp && state.full && !app && <p className="qb-muted">{c.closed}</p>}

          {state?.setUp && isLoaded && !isSignedIn && !state.full && (
            <div className="qb-card glass">
              <p className="qb-muted">{c.signInText}</p>
              <button type="button" className="qz-go fdp-go" onClick={signIn}>{c.signIn}</button>
            </div>
          )}

          {app && (
            <div className="qb-card glass fdp-app" data-status={app.status}>
              <div className="qb-h">
                <h2>{app.store_name}</h2>
                <span className="fdp-status">{c.status[app.status]}</span>
              </div>
              {app.store_url && <a href={app.store_url} target="_blank" rel="noopener noreferrer">{app.store_url.replace(/^https:\/\//, '')} ↗</a>}
              {app.public_text && <p className="qb-muted">„{app.public_text}“</p>}
              <p className="qb-muted">{c.statusText[app.status]}</p>
              {app.status === 'approved' && app.hosting_until && (
                <p className="qb-muted">{c.until(new Date(app.hosting_until).toLocaleDateString(NUMBER_LOCALE[locale], { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
              )}
              {(app.status === 'pending' || app.status === 'approved') && (
                <button type="button" className="q-btn-gl fdp-out" onClick={() => void withdraw()} disabled={busy}>{c.withdraw}</button>
              )}
              {closedApp && !again && !state?.full && (
                <button type="button" className="q-btn-gl fdp-out" onClick={() => setAgain(true)}>{c.again}</button>
              )}
            </div>
          )}

          {showForm && (state?.stores?.length ?? 0) === 0 && (
            <div className="qb-card glass">
              <p className="qb-muted">{c.noStore}</p>
              <a className="qz-go fdp-go" href="/start?goal=new">{c.noStoreCta}</a>
            </div>
          )}

          {showForm && (state?.stores?.length ?? 0) > 0 && (
            <form className="qb-card glass fdp-form" onSubmit={apply}>
              <label className="qb-label" htmlFor="fdp-store">{c.store}</label>
              <select id="fdp-store" className="qt-input" value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
                {(state?.stores?.length ?? 0) > 1 && <option value="">—</option>}
                {state?.stores?.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.url.replace(/^https:\/\//, '')}</option>)}
              </select>
              <label className="qb-label" htmlFor="fdp-text">{c.sentence}</label>
              <input id="fdp-text" className="qt-input" value={text} onChange={(e) => setText(e.target.value)} minLength={10} maxLength={LIMITS.text} required aria-describedby="fdp-text-hint" />
              <span id="fdp-text-hint" className="fdp-hint">{c.sentenceHint}</span>
              <label className="qb-label" htmlFor="fdp-note">{c.note}</label>
              <textarea id="fdp-note" className="qt-input qb-area" value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.note} />
              <label className="fdp-consent">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                <span>{c.consent}</span>
              </label>
              <button type="submit" className="qz-go fdp-go" disabled={busy || !consent || !projectId || text.trim().length < 10}>
                {busy ? c.sending : c.send}
              </button>
            </form>
          )}

          <p className="qb-fine"><a href={quanteHref(`/quante${locale === 'cs' ? '' : `?lang=${locale}`}`)}>{c.back}</a></p>
        </section>
      </main>
      <SiteFooter />
    </div>
    </div>
  )
}
