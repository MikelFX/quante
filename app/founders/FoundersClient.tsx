'use client'

// /founders (CLAUDE.md §13zza). Public: what a founder gets, the terms and the real places left (GET
// /api/founders). Signed in: apply with one of your live stores (a sentence for the Studio page + the
// consent to be shown), see the state, leave the program. Nothing here spends credits. Cream look
// (§13zze): cards and fields come from qbox.css, the rest is founders.css.

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useUser } from '@clerk/nextjs'
import { Check, Loader2 } from 'lucide-react'
import { Bag } from '@/components/cream/Bag'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import { FOUNDER_COPY } from '@/lib/founders/copy'
import { LIMITS, type FounderStatus } from '@/lib/founders/model'
import { siteHref } from '@/lib/domains'
import { NUMBER_LOCALE, type SiteLang } from '@/lib/site-lang'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import '../qbox/qbox.css'
import './founders.css'

const BAGS = ['orange', 'pink', 'green', 'yellow', 'blue', 'lilac'] as const
const TAG: Record<FounderStatus, string | undefined> = { pending: 'yellow', approved: 'green', rejected: 'peach', withdrawn: undefined }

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
  const [plain, slanted] = c.title(seats)

  return (
    <div className="ad hr" id="top" lang={locale}>
    <div className="hq qz qz-page qb fdp">
      <CreamNav lang={locale} />

      <main className="qz-main">
        <header className="qz-hero">
          <h1 className="qz-h1">{plain} <em>{slanted}</em></h1>
          <p className="qz-sub">{c.sub(perk)}</p>
        </header>

        <section className="qb-wrap" aria-live="polite">
          {state?.setUp && (
            <div className="fdp-seats">
              <ol role="img" aria-label={c.seatsAria(state.taken, state.seats)}>
                {Array.from({ length: state.seats }, (_, i) => (
                  <li key={i} data-taken={i < state.taken ? '' : undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a 9 kB still, decorative */}
                    {i < state.taken ? <img src={`/home/walk-${BAGS[i % BAGS.length]}.webp`} alt="" /> : i + 1}
                  </li>
                ))}
              </ol>
              <p>{state.full ? c.full(state.seats) : c.left(state.left, state.seats)}</p>
            </div>
          )}

          <div className="fdp-two">
            <div className="qb-card" data-c="yellow">
              <h2>{c.get}</h2>
              <ul>{c.gets(perk).map((g) => <li key={g}><Check aria-hidden="true" />{g}</li>)}</ul>
            </div>
            <div className="qb-card">
              <h2>{c.rules}</h2>
              <ul>{c.ruleList.map((g) => <li key={g}><Check aria-hidden="true" />{g}</li>)}</ul>
            </div>
          </div>

          {loading && <p className="qb-wait"><Loader2 className="qb-spin" aria-hidden="true" /> {c.loading}</p>}
          {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
          {state && !state.setUp && <p className="q-note" data-c="warn">{c.notOpen}</p>}
          {state?.setUp && state.full && !app && <p className="q-note" data-c="ok">{c.closed}</p>}

          {state?.setUp && isLoaded && !isSignedIn && !state.full && (
            <div className="qb-card fdp-one">
              <h2>{c.apply}</h2>
              <p>{c.signInText}</p>
              <button type="button" className="q-btn" onClick={signIn}>{c.signIn}</button>
            </div>
          )}

          {app && (
            <div className="qb-card fdp-one">
              <span className="q-tag" data-c={TAG[app.status]}>{c.status[app.status]}</span>
              <h2>{app.store_name}</h2>
              {app.public_text && <p>{app.public_text}</p>}
              {app.store_url && <p><a href={app.store_url} target="_blank" rel="noopener noreferrer">{app.store_url.replace(/^https:\/\//, '')}</a></p>}
              <p>{c.statusText[app.status]}{app.status === 'approved' && app.hosting_until ? ` ${c.until(new Date(app.hosting_until).toLocaleDateString(NUMBER_LOCALE[locale], { day: 'numeric', month: 'long', year: 'numeric' }))}` : ''}</p>
              {(app.status === 'pending' || app.status === 'approved') && (
                <button type="button" className="q-btn-gl" onClick={() => void withdraw()} disabled={busy}>{c.withdraw}</button>
              )}
              {closedApp && !again && !state?.full && (
                <button type="button" className="q-btn-gl" onClick={() => setAgain(true)}>{c.again}</button>
              )}
            </div>
          )}

          {showForm && (state?.stores?.length ?? 0) === 0 && (
            <div className="qb-card fdp-one">
              <Bag color="orange" size={104} />
              <p>{c.noStore}</p>
              <a className="q-btn" href="/start?goal=new">{c.noStoreCta}</a>
            </div>
          )}

          {showForm && (state?.stores?.length ?? 0) > 0 && (
            <form className="qb-card fdp-one" onSubmit={apply}>
              <h2>{c.apply}</h2>
              <label htmlFor="fdp-store">{c.store}</label>
              <select id="fdp-store" className="qb-in" value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
                {(state?.stores?.length ?? 0) > 1 && <option value="">{c.pick}</option>}
                {state?.stores?.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.url.replace(/^https:\/\//, '')}</option>)}
              </select>
              <label htmlFor="fdp-text">{c.sentence}</label>
              <input id="fdp-text" className="qb-in" value={text} onChange={(e) => setText(e.target.value)} minLength={10} maxLength={LIMITS.text} required aria-describedby="fdp-text-hint" />
              <small id="fdp-text-hint">{c.sentenceHint}</small>
              <label htmlFor="fdp-note">{c.note}</label>
              <textarea id="fdp-note" className="qb-in qb-area" value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.note} />
              <label className="fdp-yes">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                <span>{c.consent}</span>
              </label>
              <button type="submit" className="q-btn" disabled={busy || !consent || !projectId || text.trim().length < 10}>
                {busy ? c.sending : c.send}
              </button>
            </form>
          )}

          <p className="fdp-back"><a href={siteHref('/studio')}>{c.back}</a></p>
        </section>
      </main>
      <CreamFooter lang={locale} brief />
    </div>
    </div>
  )
}
