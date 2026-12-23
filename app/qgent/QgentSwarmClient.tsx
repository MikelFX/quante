'use client'

// Audit (/qgent): twenty agents in a store, live. One address and three ways to use them:
//   review: they go through the page (POST /api/qgent/swarm, NDJSON) and every finding waits for the
//           merchant's Yes / No. Nothing on the old site changes.
//   build:  they build a new store from the old one in front of the merchant: an import
//           (POST /api/qscan) and a normal generation (POST /api/quante/generate) with the findings
//           the merchant said yes to added to the brief; the stage follows the files being written.
//   speed:  one free Lighthouse run on a phone (POST /api/qgent/speed).
// Yes / No live in the browser and only shape the new store and the copied checklist. The Studio's own
// code review (changes as diffs) is a different thing.

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { Bag } from '@/components/cream/Bag'
import { useCreditsStep } from '@/components/cream/account-store'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import type { QuanteLang } from '@/lib/quante-lang'
import type { SiteLang } from '@/lib/site-lang'
import { CREDIT_COSTS } from '@/lib/config'
import { SWARM_AGENTS, agentColor, agentIndex } from '@/lib/qgent/swarm/agents'
import { acceptedBrief, type SwarmFinding } from '@/lib/qgent/swarm/model'
import { buildProjectUrl, decidePollAction, isJobStuck, phaseToStatusText, type JobStatusPayload } from '@/lib/generation-poll'
import { SwarmStage, type StagePage } from './SwarmStage'
import { BuildStage, type BuildInfo } from './BuildStage'
import { AgentBags, AgentName } from './Agent'
import { ChatGptAdsPanel } from './ChatGptAdsPanel'
import { MobileReport } from './MobileReport'
import type { MobileReport as MobileReportData } from '@/lib/mobile-speed'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './qgent.css'

type Mode = 'review' | 'build' | 'speed'
type Phase = 'idle' | 'reviewing' | 'reviewed' | 'reading' | 'building' | 'built' | 'measuring' | 'measured'
type Decision = 'yes' | 'no'

const DRAFT_KEY = 'qgent:swarm:url:v1'
const BRIEF_LIMIT = 19_900

const SEVERITY: Record<SwarmFinding['severity'], { word: string; c?: string }> = { high: { word: 'Important', c: 'peach' }, medium: { word: 'Worth fixing', c: 'yellow' }, low: { word: 'Small thing' } }
const MODES: ReadonlyArray<{ id: Mode; label: string; go: string; now: string }> = [
  { id: 'review', label: 'Check it', go: 'Send them in', now: 'They are inside…' },
  { id: 'build', label: 'Build a new one', go: 'Build it', now: 'Building…' },
  { id: 'speed', label: 'Phone speed', go: 'Measure it', now: 'Measuring…' },
]
const TICK_FIRST = 'Tick the box first. The store has to be yours, or you may use what is in it.'

const foundText = (n: number) => (n === 1 ? 'They found one thing' : `They found ${n} things`)

function price(n: number | null, currency: string | null) {
  if (n === null) return ''
  const v = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2)
  return currency ? `${v} ${currency}` : v
}

export function QgentSwarmClient({ locale = 'en', navLang = locale }: { locale?: QuanteLang; navLang?: SiteLang } = {}) {
  const { isSignedIn, isLoaded } = useUser()
  const [mode, setMode] = useState<Mode>('review')
  const [url, setUrl] = useState('')
  const [rights, setRights] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  useCreditsStep(phase)
  const [error, setError] = useState<string | null>(null)
  const [needsCredits, setNeedsCredits] = useState(false)
  const [agency, setAgency] = useState(false)

  // review
  const [page, setPage] = useState<StagePage | null>(null)
  const [findings, setFindings] = useState<SwarmFinding[]>([])
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const [streamDone, setStreamDone] = useState(false)
  const [summary, setSummary] = useState('')
  const [reviewNote, setReviewNote] = useState<string | null>(null)
  const [mobile, setMobile] = useState<{ report: MobileReportData | null; reason: string | null } | null>(null)
  const [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'open' | 'yes'>('all')
  const [copied, setCopied] = useState(false)
  // ChatGPT Ads readiness (free, runs next to the review): the address and a counter that restarts it
  const [adsCheck, setAdsCheck] = useState<{ url: string; run: number }>({ url: '', run: 0 })

  // build
  const [info, setInfo] = useState<BuildInfo | null>(null)
  const [filesDone, setFilesDone] = useState<string[]>([])
  const [writing, setWriting] = useState<string[]>([])
  const [statusText, setStatusText] = useState('')
  const [built, setBuilt] = useState<{ studioUrl: string; previewUrl: string | null } | null>(null)

  // free phone-speed check (mode 'speed'): one Lighthouse mobile run, nothing else
  const [autoSpeed, setAutoSpeed] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLOListElement | null>(null)
  const builtRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isSignedIn) return
    void fetch('/api/credits/balance').then((r) => (r.ok ? r.json() : null)).then((b) => { if (b?.tier === 'agency') setAgency(true) }).catch(() => {})
  }, [isSignedIn])

  // address typed before sign-in, or ?url= / ?mode=build from a link
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const q = new URLSearchParams(window.location.search)
        const draft = sessionStorage.getItem(DRAFT_KEY)
        if (draft) { setUrl(draft); sessionStorage.removeItem(DRAFT_KEY) } else if (q.get('url')) setUrl(q.get('url')!.slice(0, 2048))
        if (q.get('mode') === 'build') setMode('build')
        // ?mode=speed&url= comes from a form on the website: a free measurement that changes nothing, so
        // it starts by itself once signed in.
        if (q.get('mode') === 'speed') { setMode('speed'); if (q.get('url') || draft) setAutoSpeed(true) }
      } catch {}
    }, 0)
    return () => clearTimeout(t)
  }, [])

  const accepted = useMemo(() => findings.filter((f) => decisions[f.id] === 'yes'), [findings, decisions])
  const shown = useMemo(() => findings.filter((f) => revealed.has(f.id)), [findings, revealed])
  const listed = shown.filter((f) => (filter === 'open' ? !decisions[f.id] : filter === 'yes' ? decisions[f.id] === 'yes' : true))
  const busy = phase === 'reviewing' || phase === 'reading' || phase === 'building' || phase === 'measuring'

  const onReveal = useCallback((id: string) => setRevealed((r) => (r.has(id) ? r : new Set(r).add(id))), [])
  const toStage = () => requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

  const signIn = () => {
    try { sessionStorage.setItem(DRAFT_KEY, url) } catch {}
    window.location.href = `/login?redirect_url=${encodeURIComponent(`/qgent${mode === 'review' ? '' : `?mode=${mode}`}`)}`
  }

  function guard(): boolean {
    if (!url.trim() || busy) return false
    if (isLoaded && !isSignedIn) { signIn(); return false }
    if (!rights) { setError(TICK_FIRST); return false }
    setError(null)
    setNeedsCredits(false)
    return true
  }

  async function measure(e?: FormEvent) {
    e?.preventDefault()
    if (!url.trim() || busy) return
    if (isLoaded && !isSignedIn) { signIn(); return }
    setError(null)
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setMobile(null); setPage(null); setBuilt(null); setInfo(null)
    setPhase('measuring')
    toStage()
    try {
      const res = await fetch('/api/qgent/speed', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }), signal: ctrl.signal,
      })
      const d = await res.json().catch(() => null)
      if (!res.ok) { setError(d?.error ?? 'The measurement did not start. Please try again.'); setPhase('idle'); return }
      setMobile({ report: (d?.report as MobileReportData | null) ?? null, reason: typeof d?.reason === 'string' ? d.reason : null })
      setPhase('measured')
    } catch {
      if (!ctrl.signal.aborted) { setError('The connection dropped. Please try again.'); setPhase('idle') }
    }
  }

  // started from a link: run the free measurement once, as soon as we know who it is
  useEffect(() => {
    if (!autoSpeed || !isLoaded || !url.trim()) return
    setAutoSpeed(false)
    if (isSignedIn) void measure()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSpeed, isLoaded, isSignedIn, url])

  async function review(e?: FormEvent) {
    e?.preventDefault()
    if (!guard()) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setPage(null); setFindings([]); setRevealed(new Set()); setStreamDone(false); setSummary(''); setReviewNote(null); setMobile(null)
    setSelected(null); setBuilt(null); setInfo(null)
    setPhase('reviewing')
    setStatusText('Reading the page…')
    setAdsCheck((c) => ({ url, run: c.run + 1 }))
    toStage()
    try {
      const res = await fetch('/api/qgent/swarm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, rights }), signal: ctrl.signal,
      })
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => null)
        setError(d?.error ?? 'The agents could not start. Please try again.')
        setNeedsCredits(res.status === 402)
        setPhase('idle')
        return
      }
      setDecisions({})
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      let buf = ''
      const handle = (ev: Record<string, unknown>) => {
        if (ev.t === 'page') {
          setPage({ url: String(ev.url), layers: ev.layers as StagePage['layers'], total: Number(ev.total) || 0, product: (ev.product as StagePage['product']) ?? null })
          setStatusText('They are inside')
        } else if (ev.t === 'finding') {
          const f = ev.finding as SwarmFinding
          setFindings((list) => [...list, f])
        } else if (ev.t === 'speed') {
          setMobile({ report: (ev.report as MobileReportData | null) ?? null, reason: typeof ev.reason === 'string' ? ev.reason : null })
        } else if (ev.t === 'done') {
          setSummary(String(ev.summary ?? ''))
          if (ev.aiError) setReviewNote(String(ev.aiError))
          setStatusText(foundText(Number(ev.findings) || 0))
        }
      }
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        let nl: number
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim()
          buf = buf.slice(nl + 1)
          if (line) { try { handle(JSON.parse(line)) } catch {} }
        }
      }
      setStreamDone(true)
      setPhase('reviewed')
    } catch {
      if (!ctrl.signal.aborted) {
        setError('The connection dropped. What they found so far stays here.')
        setStreamDone(true)
        setPhase('reviewed')
      }
    }
  }

  async function build(e?: FormEvent) {
    e?.preventDefault()
    if (!guard()) return
    setBuilt(null); setInfo(null); setFilesDone([]); setWriting([])
    setPhase('reading')
    setStatusText('Reading your old store…')
    toStage()
    try {
      const res = await fetch('/api/qscan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: page?.url ?? url, rights }) })
      const scan = await res.json().catch(() => null)
      if (!res.ok || !scan?.summary) {
        setError(scan?.error ?? 'The old store could not be read. Please try again.')
        setPhase(page ? 'reviewed' : 'idle')
        return
      }
      const s = scan.summary as { brand: { name: string; tagline: string }; colors: string[]; productsPreview: Array<{ name: string; price: number | null; currency: string | null; image: string | null }> }
      setInfo({
        brand: s.brand.name,
        tagline: s.brand.tagline,
        colors: s.colors ?? [],
        products: (s.productsPreview ?? []).map((p) => ({ name: p.name, price: price(p.price, p.currency), image: p.image })),
      })
      setPhase('building')
      setStatusText('Designing your new store…')
      const extra = acceptedBrief(accepted, Math.max(0, Math.min(2_400, BRIEF_LIMIT - String(scan.brief).length)))
      const gen = await fetch('/api/quante/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: String(scan.brief) + (extra ? `\n${extra}` : ''), projectName: scan.projectName, parallel: true }),
      })
      const g = await gen.json().catch(() => null)
      if (!gen.ok || !g?.jobId) {
        setError(g?.code === 'billing_hold' ? 'Your last payment did not go through, so credits cannot be used right now. Settle it in Billing.' : g?.error ?? 'The building did not start. Please try again.')
        setNeedsCredits(gen.status === 402)
        setPhase(page ? 'reviewed' : 'idle')
        setInfo(null)
        return
      }
      await poll(g.jobId as string, scan.scanId as string)
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
      setPhase(page ? 'reviewed' : 'idle')
    }
  }

  async function poll(jobId: string, scanId: string) {
    const startedAt = performance.now()
    while (true) {
      await new Promise((r) => setTimeout(r, 2500))
      let payload: JobStatusPayload & { filesDone?: string[]; writing?: string | null; writingAll?: string[] }
      try {
        const r = await fetch(`/api/quante/generate/status?jobId=${jobId}`)
        if (!r.ok) continue
        payload = await r.json()
      } catch {
        continue
      }
      if (Array.isArray(payload.filesDone)) setFilesDone((prev) => (payload.filesDone!.length >= prev.length ? payload.filesDone! : prev))
      setWriting(Array.isArray(payload.writingAll) ? payload.writingAll : payload.writing ? [payload.writing] : [])
      setStatusText(phaseToStatusText(payload.phase))
      const decision = decidePollAction(payload)
      if (decision.action === 'navigate') {
        void fetch(`/api/qscan/${scanId}/project`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: decision.projectId }) }).catch(() => {})
        setWriting([])
        setBuilt({ studioUrl: buildProjectUrl(decision.projectId, decision.deploymentId, decision.codeVersionId, payload.previewUrl, decision.deployError), previewUrl: payload.previewUrl })
        setPhase('built')
        requestAnimationFrame(() => builtRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
        return
      }
      if (decision.action === 'error') {
        setError(decision.message)
        setPhase(page ? 'reviewed' : 'idle')
        return
      }
      if (isJobStuck(0, performance.now() - startedAt)) {
        setError('It took too long. Look at your dashboard, the store may be there.')
        setPhase(page ? 'reviewed' : 'idle')
        return
      }
    }
  }

  const decide = (id: string, d: Decision) => setDecisions((cur) => {
    const n = { ...cur }
    if (n[id] === d) delete n[id]
    else n[id] = d
    return n
  })

  const select = (id: string) => {
    setSelected(id)
    requestAnimationFrame(() => listRef.current?.querySelector(`[data-fid="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  async function copyChecklist() {
    const role = new Map(SWARM_AGENTS.map((a) => [a.id, a.role]))
    const text = [`Audit of ${page?.url ?? url}`, '', ...accepted.map((f) => [
      `- [ ] ${f.title} (${role.get(f.agent)})`,
      f.before && `      now: "${f.before}"`,
      f.after && `      change to: "${f.after}"`,
    ].filter(Boolean).join('\n'))].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const reset = () => {
    abortRef.current?.abort()
    setPhase('idle'); setAdsCheck({ url: '', run: 0 }); setPage(null); setFindings([]); setRevealed(new Set()); setInfo(null); setBuilt(null); setError(null)
  }

  const m = MODES.find((x) => x.id === mode)!
  const cost = (n: number) => (agency ? 'It is part of your plan.' : `It takes ${n} credits.`)
  const showBuild = phase === 'reading' || phase === 'building' || phase === 'built'
  const showReview = !showBuild && (phase === 'reviewing' || phase === 'reviewed')
  const showSpeed = phase === 'measuring' || phase === 'measured'

  return (
    <div className="ad hr" id="top" lang="en">
    <div className="hq qz qz-page qg">
      <CreamNav lang={navLang} />

      <main className="qz-main">
        <header className="qz-hero">
          <AgentBags n={5} size={78} />
          <h1 className="qz-h1">Twenty agents, <em>one store.</em></h1>
          <p className="qz-sub">They walk in, look around and tell you what stops people from buying. You say yes or no to each thing.</p>
        </header>

        <div className="qg-modes" role="radiogroup" aria-label="What should they do">
          {MODES.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={mode === x.id} onClick={() => setMode(x.id)} disabled={busy}>{x.label}</button>
          ))}
        </div>

        <form className="qz-box qz-addr" onSubmit={(e) => void (mode === 'review' ? review(e) : mode === 'speed' ? measure(e) : build(e))} aria-label={m.label}>
          <label className="qz-addr-f">
            <span className="vh">The address of the store</span>
            <input
              type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false}
              placeholder="yourstore.com" value={url} maxLength={2048} disabled={busy}
              onChange={(e) => setUrl(e.currentTarget.value)}
            />
          </label>
          <button type="submit" className="q-btn" disabled={!url.trim() || busy}>{busy ? m.now : m.go}</button>
          {mode !== 'speed' && (
            <label className="qz-addr-ok">
              <input type="checkbox" checked={rights} onChange={(e) => setRights(e.currentTarget.checked)} />
              <span>The store is mine, or I may use what is in it.</span>
            </label>
          )}
        </form>

        <p className="qz-under">
          {mode === 'review'
            ? `${cost(CREDIT_COSTS.qgent_swarm)} Nothing on your site changes.`
            : mode === 'speed'
              ? 'Free, and it takes about half a minute. Google opens your store on a slow phone and measures it.'
              : `${cost(CREDIT_COSTS.generate)} They read your store and build a new one in 2 to 4 minutes.`}
          {isLoaded && !isSignedIn ? ' You sign in first.' : ''}
        </p>
        {error && <p className="qz-err" role="alert">{error}{needsCredits && <> <Link href="/billing">Buy credits</Link></>}</p>}

        <section ref={stageRef} className="qg-work" aria-label="The agents at work">
          {showReview && (
            <div className="qg-split">
              <SwarmStage
                page={page} findings={findings} revealed={revealed} onReveal={onReveal} streamDone={streamDone}
                selected={selected} onSelect={select} decisions={decisions} statusText={statusText}
              />
              <aside className="qg-finds" aria-label="What they found">
                <header className="qg-finds-h">
                  <h2>{shown.length ? `Found ${shown.length}` : 'What they found'}</h2>
                  <div className="qg-filter" role="tablist" aria-label="Show">
                    {(['all', 'open', 'yes'] as const).map((k) => (
                      <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>
                        {k === 'all' ? 'All' : k === 'open' ? 'To decide' : `Yes, ${accepted.length}`}
                      </button>
                    ))}
                  </div>
                </header>
                <div className="qg-finds-b">
                  {summary && <p className="qg-summary">{summary}</p>}
                  {reviewNote && <p className="qg-note">{reviewNote}</p>}
                  <ol className="qg-list" ref={listRef}>
                    {listed.map((f) => {
                      const i = agentIndex(f.agent)
                      const a = SWARM_AGENTS[i]
                      const d = decisions[f.id]
                      return (
                        <li key={f.id} data-fid={f.id} data-dec={d} data-sel={selected === f.id ? '' : undefined}>
                          <button type="button" className="qg-f-h" onClick={() => setSelected(f.id)}>
                            <AgentName index={i} name={a?.name ?? ''} /><span>{a?.role}</span>
                            <em className="q-tag" data-c={SEVERITY[f.severity].c}>{SEVERITY[f.severity].word}</em>
                          </button>
                          <p className="qg-f-t">{f.title}</p>
                          {f.why && <p className="qg-f-w">{f.why}</p>}
                          {(f.before || f.after) && (
                            <div className="qg-diff">
                              {f.before && <del>{f.before}</del>}
                              {f.after && <ins>{f.after}</ins>}
                            </div>
                          )}
                          <div className="qg-f-a">
                            <button type="button" className="qg-yes" aria-pressed={d === 'yes'} onClick={() => decide(f.id, 'yes')}>Yes</button>
                            <button type="button" className="qg-no" aria-pressed={d === 'no'} onClick={() => decide(f.id, 'no')}>No</button>
                          </div>
                        </li>
                      )
                    })}
                    {!listed.length && (
                      <li className="qg-empty">{phase === 'reviewing' ? 'They are looking around. What they find shows up here.' : filter === 'all' ? 'They found nothing to change.' : 'Nothing here yet.'}</li>
                    )}
                  </ol>
                </div>
                {phase === 'reviewed' && (
                  <footer className="qg-finds-f">
                    <p>{accepted.length ? `You said yes to ${accepted.length === 1 ? 'one thing' : `${accepted.length} things`}. Take them as a checklist, or let the agents build a new store with them.` : 'Say yes to what you want to change. Then take it as a checklist, or let the agents build a new store with it.'}</p>
                    <div className="qg-btns">
                      <button type="button" className="q-btn" onClick={() => { setMode('build'); void build() }}>Build a new store{agency ? '' : `, ${CREDIT_COSTS.generate} credits`}</button>
                      <button type="button" className="q-btn q-btn-gl" disabled={!accepted.length} onClick={() => void copyChecklist()}>{copied ? 'Copied' : 'Copy the checklist'}</button>
                    </div>
                  </footer>
                )}
              </aside>
            </div>
          )}
          {showSpeed && (
            <article className="q-card qg-speed" data-testid="speed-only">
              <MobileReport report={mobile?.report ?? null} reason={mobile?.reason ?? null} waiting={phase === 'measuring'} />
              {phase === 'measuring' && <Bag size={110} color="blue" />}
              {phase === 'measured' && (
                <>
                  <p>Do you want to know what slows it down and what else to fix? The twenty agents go through the whole page.</p>
                  <div className="qg-btns">
                    <button type="button" className="q-btn" onClick={() => { setMode('review'); setPhase('idle'); if (rights) void review(); else setError(TICK_FIRST) }}>Send the agents in{agency ? '' : `, ${CREDIT_COSTS.qgent_swarm} credits`}</button>
                    <button type="button" className="q-btn q-btn-gl" onClick={() => void measure()}>Measure again</button>
                  </div>
                </>
              )}
            </article>
          )}
          {showReview && (mobile || (page && !streamDone)) && (
            <div className="q-card qg-phone"><MobileReport report={mobile?.report ?? null} reason={mobile?.reason ?? null} waiting={!mobile && !streamDone} /></div>
          )}
          {showReview && <ChatGptAdsPanel key={adsCheck.run} url={adsCheck.url} run={adsCheck.run} locale={locale} />}

          {showBuild && (
            <>
              <BuildStage info={info} filesDone={filesDone} writing={writing} finished={phase === 'built'} statusText={statusText} accepted={accepted.length} />
              {phase === 'built' && built && (
                <article className="q-card qg-built" ref={builtRef}>
                  <Bag size={104} color="yellow" />
                  <h2>Your new store is ready.</h2>
                  <p>{accepted.length ? `The ${accepted.length === 1 ? 'one change' : `${accepted.length} changes`} you said yes to ${accepted.length === 1 ? 'is' : 'are'} in it. ` : ''}Change anything you like in the Studio, then let us run it or take the code.</p>
                  <div className="qg-btns">
                    <Link href={built.studioUrl} className="q-btn">Open the Studio</Link>
                    {built.previewUrl && <a href={built.previewUrl} target="_blank" rel="noopener noreferrer" className="q-btn q-btn-gl">Look at it</a>}
                    <button type="button" className="q-btn q-btn-gl" onClick={reset}>Another store</button>
                  </div>
                </article>
              )}
            </>
          )}

          {phase === 'idle' && (
            <ul className="qg-roster" aria-label="The twenty agents">
              {SWARM_AGENTS.map((a, i) => <li key={a.id} data-c={agentColor(i)}><b>{a.name}</b><span>{a.role}</span></li>)}
            </ul>
          )}
        </section>
      </main>

      <CreamFooter lang={navLang} brief />
    </div>
    </div>
  )
}
