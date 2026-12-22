'use client'

// /qbox: the Sandbox, computers for AI agents. Public: what it is, how an agent connects (MCP / REST /
// x402 self-signup), the price (QboxDocs.tsx). Signed in: invite-only beta (QBOX_ACCESS unset:
// request access → keys) or the open paid plan (QBOX_ACCESS=open: balance, credit top-up, keys).
// Cream look (CLAUDE.md §13zzd), styles in qbox.css.

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Image from 'next/image'
import { useUser } from '@clerk/nextjs'
import { Loader2, Trash2 } from 'lucide-react'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import type { QuanteLang } from '@/lib/quante-lang'
import { QboxAgentNumbers } from './QboxAgentNumbers'
import { CodeTabs, CopyBtn, Pricing, Services } from './QboxDocs'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './qbox.css'

interface Key { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null }
interface State {
  setUp: boolean
  member: boolean
  waitlisted?: boolean
  tier?: 'paid' | 'beta'
  balance?: number | null
  paidSetUp?: boolean
  canUseCredits?: boolean
  agentPayments?: boolean
  limits?: { maxConcurrent: number; monthlyMinutes: number | null; maxTimeoutMinutes: number }
  usage?: { minutes: number; running: number; sandboxes: number }
  keys?: Key[]
}

export function QboxClient({ open, locale }: { open: boolean; locale: QuanteLang }) {
  const { isSignedIn, isLoaded } = useUser()
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [useCase, setUseCase] = useState('')
  const [keyName, setKeyName] = useState('')
  const [newKey, setNewKey] = useState<string | null>(null)
  const [credits, setCredits] = useState('10')
  const [tick, setTick] = useState(0)
  const load = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return
    let off = false
    fetch('/api/qbox/keys', { cache: 'no-store' })
      .then(async (res) => ({ res, data: await res.json().catch(() => null) }))
      .then(({ res, data }) => {
        if (off) return
        if (!res.ok || !data) setError(data?.error ?? 'Your account could not be loaded. Please try again.')
        else setState(data as State)
      })
      .catch(() => { if (!off) setError('We could not reach the server. Check your connection.') })
    return () => { off = true }
  }, [isLoaded, isSignedIn, tick])

  async function requestAccess(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const res = await fetch('/api/qbox/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ useCase }) })
    const data = await res.json().catch(() => null)
    setBusy(false)
    if (!res.ok) { setError(data?.error ?? 'Your request was not saved. Please try again.'); return }
    setState((s) => (s ? { ...s, waitlisted: true } : s))
  }

  async function createKey(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const res = await fetch('/api/qbox/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: keyName }) })
    const data = await res.json().catch(() => null)
    setBusy(false)
    if (!res.ok || !data?.key) { setError(data?.error ?? 'The key was not created. Please try again.'); return }
    setNewKey(data.key); setKeyName('')
    load()
  }

  async function topUp(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const res = await fetch('/api/qbox/topup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credits: Number(credits) }) })
    const data = await res.json().catch(() => null)
    setBusy(false)
    if (!res.ok) { setError(data?.error ?? 'The top-up did not go through. Your credits are safe.'); return }
    load()
  }

  async function revoke(id: string) {
    if (!window.confirm('Delete this key? Agents that use it stop working right away.')) return
    const res = await fetch(`/api/qbox/keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) { setError('The key was not deleted. Please try again.'); return }
    load()
  }

  const signIn = () => { window.location.href = `/login?redirect_url=${encodeURIComponent('/qbox')}` }
  const loading = !isLoaded || (isSignedIn && !state && !error)
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

  return (
    <div className="ad hr" id="top" lang="en">
    <div className="hq qz qz-page qb">
      <CreamNav lang={locale} />

      <main className="qz-main">
        <header className="qz-hero">
          <Image className="qb-cube" src="/home/i-sandbox.webp" alt="" width={132} height={132} priority />
          <h1 className="qz-h1">A computer <em>for your agent.</em></h1>
          <p className="qz-sub">
            It starts when the agent needs it and disappears when the job is done. The agent runs code and works with files
            there, never on your own machine.{open ? ' An agent with a wallet can open its own account.' : ''}
          </p>
        </header>

        <section className="qb-wrap" aria-live="polite">
          {error && <p className="q-note" data-c="err" role="alert">{error}</p>}
          {loading && <p className="qb-wait"><Loader2 className="qb-spin" aria-hidden="true" /> Loading your account</p>}

          {isLoaded && !isSignedIn && (
            <div className="qb-card qb-door">
              {open ? (
                <>
                  <h2>Get your key</h2>
                  <p>Sign in, move some credits over and create a key. That’s all your agent needs.</p>
                </>
              ) : (
                <>
                  <h2>Ask for a place</h2>
                  <p>We are letting people in slowly. Sign in and tell us what your agent should do.</p>
                </>
              )}
              <button type="button" className="q-btn" onClick={signIn}>Sign in</button>
            </div>
          )}

          {state && !state.setUp && (
            <div className="qb-card qb-door"><h2>Almost ready</h2><p>It opens in the next few days. Come back soon.</p></div>
          )}

          {state?.setUp && !state.member && (
            state.waitlisted ? (
              <div className="qb-card qb-door" data-c="green">
                <h2>You are on the list</h2>
                <p>We will write to you when it’s your turn. Your keys will then be on this page.</p>
              </div>
            ) : (
              <form className="qb-card" onSubmit={(e) => void requestAccess(e)}>
                <h2>Ask for a place</h2>
                <label className="qb-label" htmlFor="qb-use">What will your agent do there? You can leave this empty.</label>
                <textarea id="qb-use" className="qb-in qb-area" maxLength={1000} value={useCase}
                  placeholder="Test my app, open websites, count things in spreadsheets"
                  onChange={(e) => setUseCase(e.currentTarget.value)} />
                <button type="submit" className="q-btn" disabled={busy}>{busy ? 'Sending' : 'Send'}</button>
              </form>
            )
          )}

          {state?.member && state.limits && state.usage && (
            <div className="qb-mine" data-paid={state.tier === 'paid' ? '' : undefined}>
              {state.tier === 'paid' && (
                <div className="qb-card qb-bal">
                  <h2>Time left</h2>
                  {state.paidSetUp === false ? (
                    <p>We are still setting this up. Come back soon.</p>
                  ) : (
                    <>
                      <p className="qb-big"><b>{state.balance ?? 0}</b> vCPU minutes</p>
                      {state.canUseCredits ? (
                        <form className="qb-line" onSubmit={(e) => void topUp(e)}>
                          <label htmlFor="qb-credits">Credits to move here</label>
                          <input id="qb-credits" className="qb-in" type="number" min={1} max={10000} step={1} value={credits} onChange={(e) => setCredits(e.currentTarget.value)} />
                          <button type="submit" className="q-btn" disabled={busy}>Top up</button>
                        </form>
                      ) : (
                        <p>Sandbox takes credits you bought, the free ones are for stores and ads. <a href="/billing">Get credits</a></p>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="qb-card qb-keybox">
                <h2>Keys</h2>
                <p>A key lets an agent in. Give each one its own, so you can take it back.</p>
                {newKey && (
                  <div className="qb-new" role="status">
                    <p>Copy it now. We won’t show it again.</p>
                    <div><code>{newKey}</code><CopyBtn text={newKey} /></div>
                  </div>
                )}
                {!!state.keys?.length && (
                  <ul className="qb-keys">
                    {state.keys.map((k) => (
                      <li key={k.id}>
                        <span><b>{k.name}</b><code>{k.prefix}…</code></span>
                        <small>{k.last_used_at ? `Used ${new Date(k.last_used_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'Not used yet'}</small>
                        <button type="button" aria-label={`Delete ${k.name}`} onClick={() => void revoke(k.id)}><Trash2 aria-hidden="true" /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="qb-line" onSubmit={(e) => void createKey(e)}>
                  <label htmlFor="qb-name">Name of a new key</label>
                  <input id="qb-name" className="qb-in" maxLength={60} placeholder="my agent" value={keyName} onChange={(e) => setKeyName(e.currentTarget.value)} />
                  <button type="submit" className={state.tier === 'paid' ? 'q-btn-gl' : 'q-btn'} disabled={busy}>Create a key</button>
                </form>
              </div>

              <dl className="qb-use">
                <div><dt>Running now</dt><dd>{state.usage.running} of {state.limits.maxConcurrent}</dd></div>
                <div><dt>Used this month</dt><dd>{state.limits.monthlyMinutes ? `${state.usage.minutes} of ${state.limits.monthlyMinutes} minutes` : plural(state.usage.minutes, 'minute')}</dd></div>
                <div><dt>One machine lives</dt><dd>up to {state.limits.maxTimeoutMinutes} minutes</dd></div>
              </dl>
            </div>
          )}
        </section>

        <CodeTabs apiKey={newKey ?? ''} />
        {open && <Pricing />}
        {open && <Services apiKey={newKey ?? ''} />}
        <QboxAgentNumbers />

        <div className="qb-fine" id="terms">
          <p>
            What is not allowed: mining crypto, spam, attacks, scanning other people’s systems and anything illegal. We may stop
            any machine that does it.{open ? ' Time you paid for does not expire and is not refunded.' : ''}
          </p>
          {open && (
            <p>
              What you sell here is yours: you are the seller and you handle your own taxes. Not for sale: fraud, phishing,
              malware, illegal content, financial advice, gambling, adult content and anything that holds or exchanges crypto
              for others. We may block any service.
            </p>
          )}
        </div>
      </main>

      <CreamFooter lang={locale} brief />
    </div>
    </div>
  )
}
