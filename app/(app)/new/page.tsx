'use client'

import './new.css'
import { ArrowLeft, ArrowUp, Check, Globe, Package, Palette, Users } from 'lucide-react'
import Link from 'next/link'
import { Bag } from '@/components/cream/Bag'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { buildProjectUrl, decidePollAction, phaseToStatusText, isJobStuck, type JobStatusPayload } from '@/lib/generation-poll'
import { AGENCY_BATCH_SIZE, CREDIT_COSTS } from '@/lib/config'
import { NEW_DRAFT_KEY } from '@/lib/onboarding/model'

type Stage = 'chat' | 'ready' | 'generating'

interface Message {
  role: 'studio' | 'user'
  content: string
  streaming?: boolean
}

const OPENING = 'Hi! Tell me about your store. What are you selling, and who are your customers?'

// ── Level 2 reconnect: "a generation was running, then the page reloaded" ─────────────
// See docs/update-log.md. A marker is written to localStorage the moment handleGenerate()
// starts, updated with the generation_jobs id as soon as the POST /api/quante/generate
// response arrives (Level 3 — the jobId is now returned synchronously in the 202 response
// body, not streamed as a separate event), and removed on every terminal outcome reached
// *within the same page load* (success redirect, explicit error, or the polling loop's own
// stuck-job fallback). If none of those run — reload, browser/tab closed, device died — the
// marker survives, and the mount-time check below is what notices it next time this page
// loads. UPDATE (Level 3): when the marker has a jobId, the mount check now polls
// /api/quante/generate/status directly instead of only guessing from /api/projects'
// creation-time — precise and immediate, since generation runs independently of the client
// via Next.js after() and the job row is the actual source of truth.
const PENDING_KEY = 'quante:pending-generation'
// Comfortably above the 300s hard server cap (maxDuration) plus the client's own 290s
// give-up timer — a marker older than this is almost certainly abandoned, not worth
// prompting about, and is discarded silently rather than shown.
const PENDING_MAX_AGE_MS = 10 * 60_000

interface PendingGeneration {
  startedAt: number
  brief: string
  projectName: string
  jobId: string | null
}

function savePending(data: PendingGeneration) {
  try { window.localStorage.setItem(PENDING_KEY, JSON.stringify(data)) } catch {}
}

function loadPending(): PendingGeneration | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.startedAt !== 'number' || typeof parsed?.brief !== 'string') return null
    return parsed as PendingGeneration
  } catch {
    return null
  }
}

function clearPending() {
  try { window.localStorage.removeItem(PENDING_KEY) } catch {}
}

const STAGES = [
  { label: 'Reading your brief', duration: 3000 },
  { label: 'Designing the layout', duration: 5000 },
  { label: 'Writing the pages', duration: 8000 },
  { label: 'Colours and type', duration: 6000 },
  { label: 'Connecting the cart and checkout', duration: 5000 },
  { label: 'Getting the first draft ready', duration: 4000 },
]

export default function NewProjectPage() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>('chat')
  const [messages, setMessages] = useState<Message[]>([{ role: 'studio', content: OPENING }])
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [brief, setBrief] = useState('')
  const [projectName, setProjectName] = useState('')
  const [statusText, setStatusText] = useState('')
  const [error, setError] = useState('')
  // True when the last generate attempt failed for lack of credits (402) — shows a Billing link.
  const [errorNeedsCredits, setErrorNeedsCredits] = useState(false)
  // Agency: generating a store is included in the plan (no credits, fair use).
  const [agencyPlan, setAgencyPlan] = useState(false)
  useEffect(() => {
    let off = false
    fetch('/api/credits/balance')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tier?: string } | null) => { if (!off && d?.tier === 'agency') setAgencyPlan(true) })
      .catch(() => {})
    return () => { off = true }
  }, [])
  const [codeChunks, setCodeChunks] = useState('')
  const [stageIndex, setStageIndex] = useState(0)

  // Level 2 — reconnect banner state. `resumePending` is the localStorage marker found on
  // mount (null once dismissed/resolved); `resumeFoundProjectId` is set once the mount-time
  // (or manual re-)check finds a matching project; `resumeChecking` drives the button's
  // loading state so a slow /api/projects call doesn't look like a dead click.
  const [resumePending, setResumePending] = useState<PendingGeneration | null>(null)
  const [resumeFoundProjectId, setResumeFoundProjectId] = useState<string | null>(null)
  const [resumeChecked, setResumeChecked] = useState(false)
  const [resumeChecking, setResumeChecking] = useState(false)
  // Level 3 — when the marker carries a jobId, the banner polls /api/quante/generate/status
  // directly instead of only guessing from /api/projects' creation timestamps. `resumeStatusText`
  // mirrors the live phase (same text handleGenerate's own polling loop shows); `resumeError`
  // is a terminal failure/stuck-job message, distinct from "still checking".
  const [resumeStatusText, setResumeStatusText] = useState<string | null>(null)
  const [resumeError, setResumeError] = useState<string | null>(null)
  const [resumeDeploymentId, setResumeDeploymentId] = useState<string | null>(null)
  const [resumeVersionId, setResumeVersionId] = useState<string | null>(null)
  const [resumePreviewUrl, setResumePreviewUrl] = useState<string | null>(null)
  const [resumeDeployError, setResumeDeployError] = useState<string | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Runs once on mount — deliberately independent of `stage` (a reload always starts back
  // at 'chat', regardless of what stage the user was in when the page went away).
  const checkForResumableProject = useCallback(async (pending: PendingGeneration) => {
    setResumeChecking(true)
    try {
      const r = await fetch('/api/projects')
      if (r.ok) {
        const data = await r.json()
        const projects: Array<{ id: string; created_at: string }> = data.projects ?? data ?? []
        // Precise on purpose: a project must have been created AFTER this specific
        // generation started (small clock-skew buffer), not just "recently" — we know the
        // exact start time from the marker, so there's no need for the coarser "last 6
        // minutes" window the give-up-timer fallback elsewhere in this file uses.
        const cutoff = pending.startedAt - 10_000
        const match = projects
          .filter(p => new Date(p.created_at).getTime() > cutoff)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
        if (match) {
          setResumeFoundProjectId(match.id)
        }
      }
    } catch {
      // Leave resumeFoundProjectId null — banner falls back to "still checking / try again".
    } finally {
      setResumeChecking(false)
      setResumeChecked(true)
    }
  }, [])

  useEffect(() => {
    const pending = loadPending()
    if (!pending) return
    if (Date.now() - pending.startedAt > PENDING_MAX_AGE_MS) {
      clearPending()
      return
    }
    // Deliberately deferred to an effect rather than a useState lazy initializer: this page
    // is server-rendered once before hydration, `window.localStorage` doesn't exist there,
    // and a lazy initializer runs during that SSR pass too — reading it there would make the
    // client's first hydration render disagree with the server-rendered HTML (the banner
    // would pop in mismatched) instead of appearing cleanly right after mount, as it does here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResumePending(pending)
    // Level 3 — a marker with a jobId gets precise, live status via the polling effect below
    // instead of this coarser heuristic; only fall back to it when no jobId was captured
    // (e.g. the device died between calling handleGenerate() and the POST response arriving).
    if (!pending.jobId) checkForResumableProject(pending)
  }, [checkForResumableProject])

  // Level 3 — live-polls /api/quante/generate/status for a resumed job. Runs whenever there's
  // a pending marker with a jobId and no terminal outcome yet (found project / hard error).
  // Mirrors handleGenerate()'s own poll loop below, just driven by the marker instead of a
  // fresh POST response.
  useEffect(() => {
    if (!resumePending?.jobId || resumeFoundProjectId || resumeError) return
    const pending = resumePending
    const jobId = pending.jobId
    const createdAtMs = pending.startedAt
    let cancelled = false

    async function poll() {
      try {
        const r = await fetch(`/api/quante/generate/status?jobId=${jobId}`)
        if (!r.ok) {
          if (r.status === 404 && !cancelled) {
            // Job row itself is gone (very old marker, DB reset, etc.) — fall back to the
            // time-window heuristic rather than surfacing a scary error for something stale.
            checkForResumableProject(pending)
          }
          return
        }
        const payload: JobStatusPayload = await r.json()
        if (cancelled) return
        setResumeStatusText(phaseToStatusText(payload.phase))
        const decision = decidePollAction(payload)
        if (decision.action === 'navigate') {
          setResumeFoundProjectId(decision.projectId)
          setResumeDeploymentId(decision.deploymentId)
          setResumeVersionId(decision.codeVersionId)
          setResumePreviewUrl(payload.previewUrl)
          setResumeDeployError(decision.deployError)
        } else if (decision.action === 'error') {
          setResumeError(decision.message)
        } else if (isJobStuck(createdAtMs, Date.now())) {
          setResumeError('This generation seems to have stalled. Check your dashboard, or start a new one.')
        }
      } catch {
        // Network hiccup — the next tick will retry; no need to surface this as an error.
      }
    }

    poll()
    const interval = setInterval(poll, 3000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [resumePending, resumeFoundProjectId, resumeError, checkForResumableProject])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, thinking, stage])

  useEffect(() => {
    if (stage === 'chat' && !thinking) inputRef.current?.focus()
  }, [stage, thinking])

  useEffect(() => {
    if (stage !== 'generating') return
    setStageIndex(0)
    const timers: ReturnType<typeof setTimeout>[] = []
    let cumulative = 0
    for (let s = 0; s < STAGES.length - 1; s++) {
      cumulative += STAGES[s]!.duration
      const snap = s + 1
      timers.push(setTimeout(() => setStageIndex(snap), cumulative))
    }
    return () => timers.forEach(clearTimeout)
  }, [stage])

  const handleSend = useCallback(async () => {
    const text = input.trim()
    if (!text || thinking || stage !== 'chat') return

    setInput('')
    if (inputRef.current) inputRef.current.style.height = 'auto'
    setError('')

    const updated: Message[] = [...messages, { role: 'user', content: text }]
    setMessages(updated)
    setThinking(true)

    // History sent to API: exclude hardcoded opening (messages[0]), start from first user message
    const history = updated.slice(1)
      .filter(m => m.content.trim())
      .map(m => ({
        role: m.role === 'studio' ? 'assistant' as const : 'user' as const,
        content: m.content,
      }))

    try {
      const abort = new AbortController()
      abortRef.current = abort

      const res = await fetch('/api/quante/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history }),
        signal: abort.signal,
      })
      // Non-stream failures (e.g. a 401/429 from middleware or the platform) come back as a
      // plain JSON/text body — surface their message instead of a generic "No stream".
      if (!res.ok) {
        const data = await res.json().catch(() => null) as { error?: string; message?: string } | null
        throw new Error(
          data?.error || data?.message ||
          (res.status === 429 ? 'Too many messages. Please wait a while and try again.' : 'Something went wrong. Please try again.')
        )
      }
      if (!res.body) throw new Error('No stream')

      const reader = res.body.getReader()
      const dec = new TextDecoder()

      // Append an empty streaming placeholder for the answer
      setMessages(prev => [...prev, { role: 'studio', content: '', streaming: true }])
      setThinking(false)

      // The server reports failures (rate limit, invalid history, Claude errors…) as an
      // in-stream {type:'error'} event. Record it here rather than throwing inside the
      // per-line try, whose catch exists only to skip malformed lines and used to swallow it.
      const streamState: { error: string | null } = { error: null }
      // NDJSON lines can be split across network chunks — keep the trailing partial line.
      let buffer = ''
      const handleLine = (line: string) => {
        let evt: { type?: string; text?: string; brief?: string; message?: string }
        try { evt = JSON.parse(line) } catch { return /* skip malformed JSON lines */ }
        if (evt.type === 'text_chunk' && typeof evt.text === 'string') {
          const text = evt.text
          setMessages(prev => {
            const last = prev[prev.length - 1]
            return [...prev.slice(0, -1), { ...last, content: last.content + text }]
          })
        } else if (evt.type === 'ready' && typeof evt.brief === 'string') {
          const readyBrief = evt.brief
          // Finalize the answer (stop streaming cursor)
          setMessages(prev => {
            const last = prev[prev.length - 1]
            return [...prev.slice(0, -1), { ...last, streaming: false }]
          })
          setBrief(readyBrief)
          // Try to extract a project name from the brief
          const m = readyBrief.match(/^([A-Z][A-Za-z0-9\s&'.-]{1,28}?) (?:is |are |–|—)/)
          if (m) setProjectName(m[1].trim())
          setStage('ready')
        } else if (evt.type === 'error') {
          streamState.error = evt.message ||'Something went wrong. Please try again.'
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += dec.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) if (line.trim()) handleLine(line)
      }
      buffer += dec.decode()
      if (buffer.trim()) handleLine(buffer)

      if (streamState.error) throw new Error(streamState.error)

      // Stop streaming cursor if no <ready> was received
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (last?.streaming) return [...prev.slice(0, -1), { ...last, streaming: false }]
        return prev
      })
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setError((err as Error).message || 'Something went wrong. Please try again.')
      setThinking(false)
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (last?.role === 'studio' && !last.content) return prev.slice(0, -1)
        // Partial reply before the error — keep the text but stop the streaming cursor.
        if (last?.streaming) return [...prev.slice(0, -1), { ...last, streaming: false }]
        return prev
      })
    }
  }, [input, thinking, stage, messages])

  // Onboarding (/start) hands over the visitor's store description: it becomes the first message,
  // sent on arrival, so the intake chat is already answering when the page shows.
  const autoSendRef = useRef<string | null>(null)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const draft = sessionStorage.getItem(NEW_DRAFT_KEY)
        if (!draft) return
        sessionStorage.removeItem(NEW_DRAFT_KEY)
        autoSendRef.current = draft
        setInput(draft)
      } catch {}
    }, 0)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!autoSendRef.current || input !== autoSendRef.current) return
    autoSendRef.current = null
    void handleSend()
  }, [input, handleSend])

  // Level 3 — POST starts the job and returns a jobId almost immediately (generation itself
  // runs server-side via Next.js after(), decoupled from this fetch entirely — see
  // app/api/quante/generate/route.ts and docs/update-log.md). Everything below is polling
  // /api/quante/generate/status until it reports completed/failed, using the exact same
  // decidePollAction()/phaseToStatusText()/isJobStuck() pure logic the resume banner's own
  // polling effect (above) uses — so this function and a fresh-reload resume can never
  // disagree about what a given status payload means. Unlike the old NDJSON-streaming
  // version, there's no "warn at 250s / give up at 290s" special-casing: if this tab closes
  // mid-poll, the localStorage marker + jobId are all a later reload needs to pick the same
  // poll back up (that's the resume banner's job now, not this function's).
  async function handleGenerate() {
    if (!brief.trim()) return
    setStage('generating')
    setStatusText('Designing your store…')
    setError('')
    setErrorNeedsCredits(false)
    setCodeChunks('')

    // A fresh generation is starting now, so any stale resume banner from a previous reload
    // no longer applies (whatever it pointed at is moot either way).
    setResumePending(null)
    setResumeFoundProjectId(null)
    setResumeChecked(false)
    setResumeStatusText(null)
    setResumeError(null)
    setResumeDeploymentId(null)
    setResumeVersionId(null)
    setResumePreviewUrl(null)
    setResumeDeployError(null)

    const pendingStartedAt = Date.now()
    const trimmedBrief = brief.trim()
    const trimmedName = projectName.trim()
    savePending({ startedAt: pendingStartedAt, brief: trimmedBrief, projectName: trimmedName, jobId: null })

    let jobId: string
    try {
      const res = await fetch('/api/quante/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: trimmedBrief, projectName: trimmedName || undefined }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.jobId) {
        clearPending()
        const code = typeof data?.code === 'string' ? data.code : typeof data?.error === 'string' ? data.error : ''
        if (code === 'billing_hold') {
          // Account flagged after a chargeback — spending is paused until support reviews it.
          setError('Your account is on a billing hold, so credits can’t be spent right now. Please contact info@assetradigital.agency.')
        } else if (res.status === 402) {
          setError(data?.error || 'Not enough credits to generate a store.')
          setErrorNeedsCredits(true)
        } else if (res.status === 429) {
          setError(data?.error || 'Too many stores in a row. Please wait a while and try again.')
        } else {
          setError(data?.error || 'Could not start generation. Please try again.')
        }
        setStage('ready')
        return
      }
      jobId = data.jobId
      // Now the marker can carry the real jobId — from here on, a reload resumes via direct
      // status polling instead of the coarser /api/projects time-window fallback.
      savePending({ startedAt: pendingStartedAt, brief: trimmedBrief, projectName: trimmedName, jobId })
    } catch {
      clearPending()
      setError('Could not reach the server. Please check your connection and try again.')
      setStage('ready')
      return
    }

    while (true) {
      await new Promise(resolve => setTimeout(resolve, 2500))

      let payload: JobStatusPayload
      try {
        const r = await fetch(`/api/quante/generate/status?jobId=${jobId}`)
        if (!r.ok) continue // transient (5xx, brief auth hiccup, etc.) — retry next tick
        payload = await r.json()
      } catch {
        continue // network hiccup — retry next tick
      }

      setStatusText(phaseToStatusText(payload.phase))
      if (payload.rawOutputTail) setCodeChunks(payload.rawOutputTail)

      const decision = decidePollAction(payload)
      if (decision.action === 'navigate') {
        clearPending()
        router.push(buildProjectUrl(decision.projectId, decision.deploymentId, decision.codeVersionId, payload.previewUrl, decision.deployError))
        return
      }
      if (decision.action === 'error') {
        clearPending()
        setError(decision.message)
        setStage('ready')
        return
      }
      if (isJobStuck(pendingStartedAt, Date.now())) {
        clearPending()
        setError('This took too long. Check your dashboard, your store may have been saved there.')
        setStage('ready')
        return
      }
    }
  }

  // ── Generating ──────────────────────────────────────────────────────────────
  if (stage === 'generating') {
    return (
      <div className="nw">
        <div className="nw-make">
          <div>
            <Bag size={190} />
            <h1 className="q-h1" style={{ marginTop: 26 }}>Building your <em>store</em></h1>
            <p className="q-lead" role="status">{statusText}</p>
          </div>
          <ol className="nw-steps q-card">
            {STAGES.map((s, i) => (
              <li key={s.label} data-s={i < stageIndex ? 'done' : i === stageIndex ? 'now' : undefined}>
                <i aria-hidden="true">{i < stageIndex && <Check strokeWidth={3} />}</i>
                {s.label}
              </li>
            ))}
          </ol>
          {/* the code as it is being written */}
          <div className="nw-code q-plate">
            <p className="q-h3">Your store’s code, as it is being written</p>
            <pre>{codeChunks ? codeChunks.slice(-1500) : 'Waiting for the first lines…'}</pre>
          </div>
        </div>
        {error && <p className="q-note" data-c="err" role="alert" style={{ marginTop: 24 }}>{error}</p>}
      </div>
    )
  }

  const ready = !!brief.trim()

  return (
    <div className="nw">
      <h1 className="q-h1">{stage === 'ready' ? <>Your store <em>brief</em></> : <>A new <em>store</em></>}</h1>
      <p className="q-lead">
        {stage === 'ready'
          ? 'Read it through and change what you like. The store is built from these words.'
          : 'Say what you sell. A few answers later the whole store is built: pages, products, cart and checkout.'}
      </p>
      {agencyPlan && stage === 'chat' && (
        <p className="q-lead">Several stores? <Link href="/new/batch" className="q-link">Build up to {AGENCY_BATCH_SIZE} at once</Link></p>
      )}

      <div className="nw-grid">
        <div>
          {/* Resume banner: shown when a generation marker survived a reload/crash. Level 3 —
              when the marker has a jobId, status comes live from the polling effect above
              (resumeStatusText/resumeError) instead of the older /api/projects heuristic, which
              now only runs as a fallback for markers without one. */}
          {resumePending && (() => {
            const isLive = !!resumePending.jobId && !resumeFoundProjectId && !resumeError
            return (
              <div className="q-note nw-resume" data-c={resumeError ? 'err' : resumeFoundProjectId ? 'ok' : 'warn'}>
                <p role="status">
                  {resumeFoundProjectId
                    ? 'The store you started before this page reloaded is finished.'
                    : resumeError
                      ? resumeError
                      : isLive
                        ? (resumeStatusText || 'A store is still being built. Checking how far it is…')
                        : 'A store was still being built when this page last closed.'}
                </p>
                <p>“{resumePending.brief}”</p>
                <div className="q-row">
                  {resumeFoundProjectId ? (
                    <button
                      type="button"
                      className="q-btn q-btn-s"
                      onClick={() => {
                        clearPending()
                        router.push(buildProjectUrl(resumeFoundProjectId, resumeDeploymentId, resumeVersionId, resumePreviewUrl, resumeDeployError))
                      }}
                    >
                      Open the finished store
                    </button>
                  ) : resumePending.jobId ? null : (
                    // No job id (an older marker): the only way to find out is to ask again.
                    <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => checkForResumableProject(resumePending)} disabled={resumeChecking}>
                      {resumeChecking ? 'Checking…' : resumeChecked ? 'Not found yet, check again' : 'Check now'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="q-btn q-btn-gl q-btn-s"
                    onClick={() => {
                      clearPending()
                      setResumePending(null)
                      setResumeFoundProjectId(null)
                      setResumeError(null)
                      setResumeStatusText(null)
                      setResumeDeploymentId(null)
                      setResumeVersionId(null)
                      setResumePreviewUrl(null)
                    }}
                  >
                    Forget it, start fresh
                  </button>
                </div>
              </div>
            )
          })()}

          <div className="q-card nw-talk">
            {stage === 'ready' ? (
              <div className="nw-brief q-pad">
                <label className="q-field">
                  The brief
                  <textarea className="q-in" value={brief} onChange={e => setBrief(e.target.value)} rows={8} />
                </label>
                <label className="q-field">
                  Name of the store
                  <input className="q-in" type="text" value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="My store" />
                </label>
                {error && (
                  <p className="q-note" data-c="err" role="alert" style={{ margin: 0 }}>
                    {error}
                    {errorNeedsCredits && <> <Link href="/billing">Buy credits</Link></>}
                  </p>
                )}
                <div className="q-row">
                  <button type="button" className="nw-back" onClick={() => { setStage('chat'); setError('') }}><ArrowLeft aria-hidden="true" /> Back to the talk</button>
                  <div className="q-row">
                    <span className="nw-price">{agencyPlan ? 'Included in Agency' : `${CREDIT_COSTS.generate} credits`}</span>
                    <button type="button" className="q-btn" onClick={handleGenerate} disabled={!ready}>Build the store</button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="nw-msgs">
                  {messages.map((msg, i) => (
                    <div key={i} className="nw-msg" data-me={msg.role === 'user' || undefined}>
                      {msg.role === 'studio' && <span className="nw-face"><Bag size={30} /></span>}
                      <div>
                        {msg.content}
                        {msg.streaming && <span className="nw-caret" />}
                      </div>
                    </div>
                  ))}
                  {thinking && (
                    <div className="nw-msg" role="status" aria-label="Writing an answer">
                      <span className="nw-face"><Bag size={30} /></span>
                      <span className="nw-dots"><i /><i /><i /></span>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
                <div className="nw-say">
                  <textarea
                    ref={inputRef}
                    aria-label="Your message"
                    value={input}
                    disabled={thinking}
                    onChange={e => {
                      setInput(e.target.value)
                      e.target.style.height = 'auto'
                      e.target.style.height = Math.min(e.target.scrollHeight, 130) + 'px'
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
                    }}
                    placeholder={thinking ? '' : 'Handmade candles for…'}
                    rows={1}
                  />
                  <button type="button" className="q-btn nw-send" aria-label="Send" onClick={handleSend} disabled={!input.trim() || thinking}><ArrowUp aria-hidden="true" /></button>
                </div>
              </>
            )}
          </div>
          {error && stage === 'chat' && <p className="q-note" data-c="err" role="alert" style={{ marginTop: 20 }}>{error}</p>}
        </div>

        <aside className="nw-side">
          <div className="q-card nw-tips">
            <h2 className="q-h2">Good to say</h2>
            <ul>
              <li><Package aria-hidden="true" />What you sell, with a few products and prices</li>
              <li><Users aria-hidden="true" />Who buys it and why</li>
              <li><Palette aria-hidden="true" />The look and tone you have in mind</li>
              <li><Globe aria-hidden="true" />The language and the currency</li>
            </ul>
          </div>
          <p className="nw-cost">
            {agencyPlan
              ? <><b>Included in Agency.</b> The talk is free too.</>
              : <>The talk is free. Building the store costs <b>{CREDIT_COSTS.generate} credits</b>, and they come back if it fails.</>}
          </p>
          <p className="nw-cost">Already have a store somewhere? <Link href="/qscan">Import it</Link></p>
        </aside>
      </div>
    </div>
  )
}
