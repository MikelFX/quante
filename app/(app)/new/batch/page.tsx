'use client'

// /new/batch — Agency batch generation: up to AGENCY_BATCH_SIZE stores from one list. Each store
// runs through the same generator as a single one (lib/generation/run.ts), a few at a time
// (lib/generation/batch.ts). ?b=<batchId> shows the batch's progress; the page polls it, which
// also keeps the queue moving where the server's own chain can't (previews).

import '../new.css'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE } from '@/lib/config'
import { phaseToStatusText, type GenerationPhase } from '@/lib/generation-poll'

interface Row { name: string; brief: string }
interface Job {
  id: string
  name: string | null
  status: 'queued' | 'running' | 'completed' | 'failed'
  phase: string | null
  projectId: string | null
  previewUrl: string | null
  error: string | null
  deployError: string | null
}

const EMPTY: Row = { name: '', brief: '' }
const POLL_MS = 4000

export default function BatchPage() {
  // useSearchParams needs a Suspense boundary for the static shell.
  return <Suspense fallback={null}><BatchPageInner /></Suspense>
}

function BatchPageInner() {
  const params = useSearchParams()
  const batchId = params.get('b')
  const [plan, setPlan] = useState<'loading' | 'agency' | 'other'>('loading')

  useEffect(() => {
    let off = false
    fetch('/api/credits/balance')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tier?: string } | null) => { if (!off) setPlan(d?.tier === 'agency' ? 'agency' : 'other') })
      .catch(() => { if (!off) setPlan('other') })
    return () => { off = true }
  }, [])

  return (
    <div className="nw">
      <h1 className="q-h1">Many stores <em>at once</em></h1>
      <p className="q-lead">
        Up to {AGENCY_BATCH_SIZE} stores from one list. Every one is built the same way as a single store,
        {` ${AGENCY_BATCH_CONCURRENCY}`} at a time. Included in Agency, with a fair use of {AGENCY_FAIR_USE.generationsPerDay} stores a day.
      </p>
      <div className="nw-batch">
        {plan === 'loading' ? null
          : plan === 'other' ? (
            <div className="q-card q-pad" style={{ justifyItems: 'start' }}>
              <h2 className="q-h2">This comes with the Agency plan</h2>
              <p className="q-sub">One store at a time works on every account.</p>
              <div className="q-row">
                <Link href="/billing#agency" className="q-btn">See the Agency plan</Link>
                <Link href="/new" className="q-btn q-btn-gl">Build one store</Link>
              </div>
            </div>
          )
            : batchId ? <Progress batchId={batchId} />
              : <BatchForm />}
      </div>
    </div>
  )
}

function BatchForm() {
  const router = useRouter()
  const [rows, setRows] = useState<Row[]>([{ ...EMPTY }])
  const [paste, setPaste] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const filled = rows.filter((r) => r.brief.trim())
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  // One store per paragraph (blank line between stores), appended after the filled rows.
  const splitPaste = () => {
    const blocks = (paste ?? '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
    const next = [...rows.filter((r) => r.brief.trim() || r.name.trim()), ...blocks.map((brief) => ({ name: '', brief }))]
    setRows((next.length ? next : [{ ...EMPTY }]).slice(0, AGENCY_BATCH_SIZE))
    setPaste(null)
  }

  const submit = async () => {
    if (submitting || !filled.length) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/quante/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: filled.map((r) => ({ name: r.name.trim(), brief: r.brief.trim() })) }),
      })
      const data = (await res.json().catch(() => ({}))) as { batchId?: string; error?: string }
      if (!res.ok || !data.batchId) {
        setError(data.error ?? 'Could not start the batch. Please try again.')
        setSubmitting(false)
        return
      }
      router.replace(`/new/batch?b=${data.batchId}`)
    } catch {
      setError('Could not start the batch. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <>
      {rows.map((r, i) => (
        <div key={i} className="q-card q-pad">
          <div className="q-row">
            <h2 className="q-h3">Store {i + 1}</h2>
            {rows.length > 1 && (
              <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Remove</button>
            )}
          </div>
          <input className="q-in" aria-label={`Store ${i + 1} name`} placeholder="Name (optional)" maxLength={100} value={r.name}
            onChange={(e) => set(i, { name: e.currentTarget.value })} />
          <textarea className="q-in" aria-label={`Store ${i + 1} brief`} placeholder="What it sells and to whom, the look and tone, the language and currency"
            rows={3} maxLength={20000} value={r.brief} onChange={(e) => set(i, { brief: e.currentTarget.value })} />
        </div>
      ))}

      {paste !== null && (
        <div className="q-card q-pad">
          <label className="q-field">
            Paste your list: one store per paragraph, with an empty line between them
            <textarea className="q-in" rows={8} value={paste} onChange={(e) => setPaste(e.currentTarget.value)} autoFocus />
          </label>
          <div className="q-row" style={{ justifyContent: 'flex-start' }}>
            <button type="button" className="q-btn" onClick={splitPaste}>Add as stores</button>
            <button type="button" className="q-btn q-btn-gl" onClick={() => setPaste(null)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="q-row" style={{ justifyContent: 'flex-start' }}>
        <button type="button" className="q-btn q-btn-gl" disabled={rows.length >= AGENCY_BATCH_SIZE}
          onClick={() => setRows((rs) => [...rs, { ...EMPTY }])}>
          Add a store
        </button>
        {paste === null && (
          <button type="button" className="q-btn q-btn-gl" onClick={() => setPaste('')}>Paste a list</button>
        )}
      </div>

      <div className="q-card q-pad" style={{ background: 'var(--q-yellow)' }}>
        <div className="q-row">
          <span className="q-h3">{filled.length} of {AGENCY_BATCH_SIZE} stores ready to build</span>
          <button type="button" className="q-btn" disabled={!filled.length || submitting} onClick={submit}>
            {submitting ? 'Starting…' : filled.length > 1 ? `Build ${filled.length} stores` : 'Build the store'}
          </button>
        </div>
      </div>
      <div aria-live="polite">{error && <p role="alert" className="q-note" data-c="err" style={{ margin: 0 }}>{error}</p>}</div>
    </>
  )
}

type Tone = 'green' | 'yellow' | 'pink' | 'blue' | 'peach' | undefined

function statusOf(j: Job): { text: string; tone: Tone } {
  if (j.status === 'queued') return { text: 'Waiting', tone: undefined }
  if (j.status === 'running') return { text: phaseToStatusText((j.phase ?? 'designing') as GenerationPhase), tone: 'blue' }
  if (j.status === 'failed') return { text: 'Failed', tone: 'peach' }
  return j.deployError ? { text: 'Built, the draft needs a fix', tone: 'yellow' } : { text: 'Built', tone: 'green' }
}

function Progress({ batchId }: { batchId: string }) {
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/quante/batch/${batchId}`, { cache: 'no-store' })
    const data = (await res.json().catch(() => ({}))) as { jobs?: Job[]; error?: string }
    if (!res.ok || !data.jobs) { setError(data.error ?? 'Could not load the batch.'); return false }
    setJobs(data.jobs)
    return data.jobs.some((j) => j.status === 'queued' || j.status === 'running')
  }, [batchId])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let off = false
    const tick = async () => {
      const more = await load().catch(() => true)
      if (!off && more) timer = setTimeout(tick, POLL_MS)
    }
    void tick()
    return () => { off = true; if (timer) clearTimeout(timer) }
  }, [load])

  const counts = useMemo(() => {
    const c = { queued: 0, running: 0, completed: 0, failed: 0 }
    for (const j of jobs ?? []) c[j.status]++
    return c
  }, [jobs])

  if (error) return <p role="alert" className="q-note" data-c="err">{error}</p>
  if (!jobs) return <p className="q-sub">Loading your stores…</p>
  const done = counts.queued + counts.running === 0

  return (
    <>
      <div className="q-card q-pad" aria-live="polite" style={{ background: done ? 'var(--q-green)' : 'var(--q-yellow)' }}>
        <h2 className="q-h2">{counts.completed} of {jobs.length} built</h2>
        <p className="q-sub" style={{ color: 'var(--q-fg2)' }}>
          {[counts.running && `${counts.running} in progress`, counts.queued && `${counts.queued} waiting`, counts.failed && `${counts.failed} failed`].filter(Boolean).join(', ')}
          {counts.running + counts.queued + counts.failed > 0 && '. '}
          {done
            ? 'Open a store in the Studio to check it and keep editing.'
            : 'You can leave this page. The work goes on and the stores appear on your dashboard one by one.'}
        </p>
      </div>

      {jobs.map((j, i) => {
        const s = statusOf(j)
        return (
          <div key={j.id} className="q-card nw-job">
            <div style={{ minWidth: 0 }}>
              <div className="q-row" style={{ justifyContent: 'flex-start' }}>
                <h3 className="q-h3">{j.name || `Store ${i + 1}`}</h3>
                <span className="q-tag" data-c={s.tone}>{s.text}</span>
              </div>
              {j.status === 'failed' && j.error && <p>{j.error}</p>}
            </div>
            {j.projectId && (
              <div className="q-row">
                {j.previewUrl && <a href={j.previewUrl} target="_blank" rel="noopener noreferrer" className="q-btn q-btn-gl q-btn-s">See the draft</a>}
                <Link href={`/project/${j.projectId}`} className="q-btn q-btn-s">Open in Studio</Link>
              </div>
            )}
          </div>
        )
      })}

      {done && (
        <div className="q-row" style={{ justifyContent: 'flex-start' }}>
          <Link href="/new/batch" className="q-btn q-btn-gl">Start another list</Link>
          <Link href="/dashboard" className="q-btn q-btn-gl">Dashboard</Link>
        </div>
      )}
    </>
  )
}
