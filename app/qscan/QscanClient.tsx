'use client'

// /qscan, Import a store: one field (the address) and one button. Then what we found (products, photos,
// videos, colors, fonts) → "Build my new store" (a normal generation with the scan's brief, POST
// /api/quante/generate) → the new store is a regular project, and the merchant picks how to keep it:
// the Studio, hosting with us (/api/hosting/subscribe) or the code (/api/export).
//
// Signed out, the address is kept in sessionStorage across sign-in and the visitor clicks once more.
// A running build is kept there too, so a reload picks the polling back up.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { Bag } from '@/components/cream/Bag'
import { useCreditsStep } from '@/components/cream/account-store'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import type { QuanteLang } from '@/lib/quante-lang'
import type { SiteLang } from '@/lib/site-lang'
import { CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD } from '@/lib/config'
import { buildProjectUrl, decidePollAction, isJobStuck, phaseToStatusText, type JobStatusPayload } from '@/lib/generation-poll'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './qscan.css'

interface ScanSummary {
  url: string
  platform: string
  platformLabel: string
  brand: { name: string; tagline: string; description: string; logo: string | null }
  language: string
  currency: string | null
  colors: string[]
  fonts: string[]
  pagesScanned: number
  products: number
  productsPreview: Array<{ name: string; price: number | null; currency: string | null; image: string | null }>
  texts: number
  images: number
  imagesFound: number
  videos: number
  videosFound: number
  motion: string[]
}

interface Scan { scanId: string; summary: ScanSummary; brief: string; projectName: string }

interface Built {
  projectId: string
  studioUrl: string
  previewUrl: string | null
}

type Stage = 'idle' | 'scanning' | 'scanned' | 'building' | 'built'

const DRAFT_KEY = 'qscan:url:v1'
const RUN_KEY = 'qscan:run:v1'

const SCAN_STEPS = ['Reading the pages', 'Finding products and prices', 'Copying photos and videos', 'Looking at colors, fonts and words']

function price(n: number | null, currency: string | null) {
  if (n === null) return ''
  const v = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2)
  return currency ? `${v} ${currency}` : v
}

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export function QscanClient({ locale = 'en', navLang = locale }: { locale?: QuanteLang; navLang?: SiteLang } = {}) {
  const { isSignedIn, isLoaded } = useUser()
  const [url, setUrl] = useState('')
  const [rights, setRights] = useState(false)
  const [stage, setStage] = useState<Stage>('idle')
  const [step, setStep] = useState(0)
  const [scan, setScan] = useState<Scan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [needsCredits, setNeedsCredits] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [built, setBuilt] = useState<Built | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [agency, setAgency] = useState(false)
  const [busy, setBusy] = useState<null | 'month' | 'year' | 'code'>(null)
  useCreditsStep(`${stage} ${busy}`)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const resultRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isSignedIn) return
    void (async () => {
      try {
        const res = await fetch('/api/credits/balance')
        if (!res.ok) return
        const b = (await res.json()) as { balance?: number | null; tier?: string }
        if (typeof b.balance === 'number') setBalance(b.balance)
        setAgency(b.tier === 'agency')
      } catch {}
    })()
  }, [isSignedIn])

  // The scan is one request; the steps only show what it is doing meanwhile.
  useEffect(() => {
    if (stage !== 'scanning') return
    const t = setInterval(() => setStep((s) => Math.min(s + 1, SCAN_STEPS.length - 1)), 9000)
    return () => clearInterval(t)
  }, [stage])

  const toResult = () => requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

  const signIn = () => {
    try { sessionStorage.setItem(DRAFT_KEY, url) } catch {}
    window.location.href = `/login?redirect_url=${encodeURIComponent('/qscan')}`
  }

  async function startScan(e?: FormEvent) {
    e?.preventDefault()
    if (!url.trim() || stage === 'scanning' || stage === 'building') return
    if (isLoaded && !isSignedIn) return signIn()
    if (!rights) {
      setError('Tick the box first. The store has to be yours, or you may use what is in it.')
      return
    }
    setError(null)
    setNeedsCredits(false)
    setScan(null)
    setBuilt(null)
    setStep(0)
    setStage('scanning')
    try {
      const res = await fetch('/api/qscan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, rights }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.summary) {
        setError(data?.error ?? 'We could not read it. Try it again.')
        setStage('idle')
        return
      }
      setScan(data as Scan)
      setStage('scanned')
      toResult()
    } catch {
      setError('We could not connect. Check your internet and try again.')
      setStage('idle')
    }
  }

  async function build() {
    if (!scan) return
    setError(null)
    setNeedsCredits(false)
    setStage('building')
    setStatusText('Designing your store…')
    try {
      const res = await fetch('/api/quante/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: scan.brief, projectName: scan.projectName }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.jobId) {
        if (data?.code === 'billing_hold') setError('You cannot spend credits right now. Write to us at info@assetradigital.agency.')
        else {
          setError(data?.error ?? 'The building did not start. Try it again.')
          setNeedsCredits(res.status === 402)
        }
        setStage('scanned')
        return
      }
      const startedAt = Date.now()
      try { sessionStorage.setItem(RUN_KEY, JSON.stringify({ scan, jobId: data.jobId, startedAt })) } catch {}
      await poll(data.jobId as string, startedAt, scan)
    } catch {
      setError('We could not connect. Check your internet and try again.')
      setStage('scanned')
    }
  }

  async function poll(jobId: string, startedAt: number, scanFor: Scan) {
    setStage('building')
    toResult()
    const done = () => { try { sessionStorage.removeItem(RUN_KEY) } catch {} }
    while (true) {
      await new Promise((r) => setTimeout(r, 2500))
      let payload: JobStatusPayload
      try {
        const r = await fetch(`/api/quante/generate/status?jobId=${jobId}`)
        if (!r.ok) continue
        payload = await r.json()
      } catch {
        continue
      }
      setStatusText(phaseToStatusText(payload.phase))
      const decision = decidePollAction(payload)
      if (decision.action === 'navigate') {
        done()
        // The dashboard shows the import under the store it built (qscan_scans.project_id, migration-grideet.sql).
        void fetch(`/api/qscan/${scanFor.scanId}/project`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: decision.projectId }),
        }).catch(() => {})
        setBuilt({
          projectId: decision.projectId,
          studioUrl: buildProjectUrl(decision.projectId, decision.deploymentId, decision.codeVersionId, payload.previewUrl, decision.deployError),
          previewUrl: payload.previewUrl,
        })
        setStage('built')
        toResult()
        return
      }
      if (decision.action === 'error') {
        done()
        setError(decision.message)
        setStage('scanned')
        return
      }
      if (isJobStuck(startedAt, Date.now())) {
        done()
        setError('It took too long. Look at your dashboard, the store may already be there.')
        setStage('scanned')
        return
      }
    }
  }

  async function host(interval: 'month' | 'year') {
    if (!built) return
    setBusy(interval)
    setError(null)
    try {
      const res = await fetch('/api/hosting/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: built.projectId, interval }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      setError(data?.error ?? 'The payment page did not open. Try it again.')
    } catch {
      setError('We could not connect. Try it again.')
    }
    setBusy(null)
  }

  async function takeCode() {
    if (!built) return
    setBusy('code')
    setError(null)
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: built.projectId }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.error ?? 'The download is not ready. Try it again.')
      } else {
        const blob = await res.blob()
        const name = res.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] ?? 'store.zip'
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      }
    } catch {
      setError('We could not connect. Try it again.')
    }
    setBusy(null)
  }

  // Restore the address typed before sign-in, or pick a running build back up.
  // (after poll() is declared; state is set from a timer, not synchronously in the effect)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const draft = sessionStorage.getItem(DRAFT_KEY)
        if (draft) {
          setUrl(draft)
          sessionStorage.removeItem(DRAFT_KEY)
        } else {
          // /qscan?url=<address> (the dashboard, /start) fills the field; the box still waits for the visitor.
          const asked = new URLSearchParams(window.location.search).get('url')
          if (asked) setUrl(asked.slice(0, 2048))
        }
        const run = sessionStorage.getItem(RUN_KEY)
        if (run) {
          const saved = JSON.parse(run) as { scan: Scan; jobId: string; startedAt: number }
          if (saved?.jobId && saved.scan) {
            setScan(saved.scan)
            setUrl(saved.scan.summary.url)
            void poll(saved.jobId, saved.startedAt, saved.scan)
          }
        }
      } catch {}
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const reset = () => {
    setStage('idle')
    setScan(null)
    setBuilt(null)
    setError(null)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const s = scan?.summary
  const scanning = stage === 'scanning'

  return (
    <div className="ad hr" id="top" lang="en">
    <div className="hq qz qz-page qs">
      <CreamNav lang={navLang} />

      <main className="qz-main">
        <header className="qz-hero">
          <Bag size={128} color={scanning || stage === 'building' ? 'green' : 'orange'} />
          <h1 className="qz-h1">Bring your store <em>over.</em></h1>
          <p className="qz-sub">Paste its address. We take the products, photos, videos and words and build you a new store that looks far better.</p>
        </header>

        <form className="qz-box qz-addr" onSubmit={(e) => void startScan(e)} aria-label="Import a store">
          <label className="qz-addr-f">
            <span className="vh">The address of your store</span>
            <input
              ref={inputRef}
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="yourstore.com"
              value={url}
              maxLength={2048}
              disabled={scanning || stage === 'building'}
              onChange={(e) => setUrl(e.currentTarget.value)}
            />
          </label>
          <button type="submit" className="q-btn" disabled={!url.trim() || scanning || stage === 'building'}>{scanning ? 'Reading…' : 'Read my store'}</button>
          <label className="qz-addr-ok">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.currentTarget.checked)} />
            <span>The store is mine, or I may use what is in it.</span>
          </label>
        </form>

        <p className="qz-under">Shopify, WooCommerce, Shoptet or any other website. Reading it is free{isLoaded && !isSignedIn ? ', you only sign in' : ''}.</p>
        {error && <p className="qz-err" role="alert">{error}{needsCredits && <> <Link href="/billing">Buy credits</Link></>}</p>}

        {stage === 'idle' && (
          <ol className="qs-how">
            <li data-c="yellow"><h2>We read it.</h2><p>Every page anybody can see: products, prices, photos, short videos, colors and words.</p></li>
            <li data-c="green"><h2>We build a new one.</h2><p>Same products, a new design, a cart and a checkout. It takes {CREDIT_COSTS.generate} credits.</p></li>
            <li data-c="pink"><h2>You decide.</h2><p>Change anything you like, then let us run it or take the code. Your old store stays as it is.</p></li>
          </ol>
        )}

        <section ref={resultRef} className="qs-result" aria-live="polite">
          {scanning && (
            <ol className="qs-steps" aria-label="How far we are">
              {SCAN_STEPS.map((t, i) => <li key={t} data-state={i < step ? 'done' : i === step ? 'now' : undefined}>{t}</li>)}
            </ol>
          )}

          {s && stage !== 'scanning' && (
            <article className="q-card qs-card">
              <header className="qs-head">
                {s.brand.logo
                  /* eslint-disable-next-line @next/next/no-img-element */
                  ? <img src={s.brand.logo} alt="" className="qs-logo" />
                  : <span className="qs-logo" aria-hidden="true">{s.brand.name.slice(0, 1)}</span>}
                <div>
                  <h2>{s.brand.name}</h2>
                  <p>{[hostOf(s.url), s.platformLabel, s.currency].filter(Boolean).join(', ')}</p>
                </div>
                {stage === 'scanned' && <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={reset}>Another store</button>}
              </header>

              <dl className="qs-nums">
                <div data-c="yellow"><dt>Products</dt><dd>{s.products}</dd></div>
                <div data-c="blue"><dt>Photos</dt><dd>{s.images}</dd></div>
                <div data-c="pink"><dt>Videos</dt><dd>{s.videos}</dd></div>
                <div data-c="green"><dt>Pages</dt><dd>{s.pagesScanned}</dd></div>
              </dl>

              {(s.colors.length > 0 || s.fonts.length > 0) && (
                <div className="qs-look">
                  {s.colors.length > 0 && <div className="qs-sw" aria-label="Your colors">{s.colors.map((c) => <span key={c} style={{ background: c }} title={c} />)}</div>}
                  {s.fonts.length > 0 && <p>{s.fonts.join(', ')}</p>}
                </div>
              )}

              {s.productsPreview.length > 0 ? (
                <ul className="qs-products" aria-label="Products we found">
                  {s.productsPreview.map((p, i) => (
                    <li key={i}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span>{p.image && <img src={p.image} alt="" loading="lazy" />}</span>
                      <b>{p.name}</b>
                      <small>{price(p.price, p.currency)}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="q-note" data-c="warn">We could not read any products, some stores hide them. We build the new store from the words and photos and you add products in the Studio.</p>
              )}
              {s.videosFound > s.videos && (
                <p className="qs-small">We could not copy {s.videosFound - s.videos} of {s.videosFound} videos. They are on YouTube or Vimeo, or they are too long. You can add them in the Studio.</p>
              )}

              {stage === 'scanned' && (
                <div className="qs-cta">
                  <button type="button" className="q-btn" onClick={() => void build()}>Build my new store</button>
                  <p>{agency ? 'It is part of your plan.' : <>It takes {CREDIT_COSTS.generate} credits.{balance !== null && <> You have {balance}. <Link href="/billing">Buy more</Link></>}</>}</p>
                </div>
              )}

              {stage === 'building' && (
                <div className="qs-building" role="status">
                  <Bag size={84} color="pink" />
                  <p><b>{statusText || 'Designing your store…'}</b>It usually takes 2 to 4 minutes. You can leave, the store will be on your dashboard.</p>
                </div>
              )}
            </article>
          )}

          {stage === 'built' && built && (
            <article className="q-card qs-card qs-done">
              <Bag size={104} color="yellow" />
              <h2>Your new store is ready.</h2>
              {built.previewUrl && <p><a href={built.previewUrl} target="_blank" rel="noopener noreferrer">Look at it</a></p>}
              <div className="qs-choices">
                <section data-c="yellow">
                  <h3>Change it first</h3>
                  <p>Write what you want in the chat, or click a text and rewrite it.</p>
                  <Link href={built.studioUrl} className="q-btn">Open the Studio</Link>
                </section>
                <section>
                  <h3>We run it for you</h3>
                  <p>On your own domain, with payments and updates.</p>
                  <div>
                    <button type="button" className="q-btn q-btn-gl" disabled={!!busy} onClick={() => void host('month')}>{busy === 'month' ? 'Opening…' : `$${HOSTING_MONTHLY_USD} a month`}</button>
                    <button type="button" className="q-btn q-btn-gl" disabled={!!busy} onClick={() => void host('year')}>{busy === 'year' ? 'Opening…' : `$${HOSTING_ANNUAL_USD} a year`}</button>
                  </div>
                </section>
                <section>
                  <h3>Take the code</h3>
                  <p>The whole store, yours to run anywhere. {CREDIT_COSTS.export} credits, once.</p>
                  <button type="button" className="q-btn q-btn-gl" disabled={!!busy} onClick={() => void takeCode()}>{busy === 'code' ? 'Getting it ready…' : 'Download'}</button>
                </section>
              </div>
              <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={reset}>Bring another store over</button>
            </article>
          )}
        </section>
      </main>

      <CreamFooter lang={navLang} brief />
    </div>
    </div>
  )
}
