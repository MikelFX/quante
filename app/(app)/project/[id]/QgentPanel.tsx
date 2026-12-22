'use client'

// Qgent in the Studio (shop mode, 2026-10-08). Qgent goes through the store on request
// (POST /api/projects/[id]/qgent/review) and proposes fixes. Each fix is shown as a diff and
// applied only when the merchant confirms it; money-related ones (prices, currency, cart,
// shipping / payment wording) need a second confirmation. An applied fix is a DRAFT code
// version — shoppers see it after Publish — and can be undone. Everything is logged.

import { useCallback, useEffect, useState } from 'react'
import { Bag } from '@/components/cream/Bag'

type Status = 'proposed' | 'advice' | 'applied' | 'rejected' | 'reverted' | 'failed' | 'stale'

interface Hunk { path: string; line: number; lines: Array<{ t: ' ' | '-' | '+'; text: string }> }

interface Action {
  id: string
  reviewId: string | null
  title: string
  why: string
  area: string
  severity: 'high' | 'medium' | 'low'
  status: Status
  sensitiveReasons: string[]
  hunks: Hunk[]
  appliedVersionNo: number | null
  revertedVersionNo: number | null
  creditsCharged: number
  error: string | null
  createdAt: string
  confirmedAt: string | null
  sensitiveConfirmedAt: string | null
  revertedAt: string | null
}

interface AdsBrief { brand: string; audience: string; tone: string; products: Array<{ name: string; description: string }> }

interface State {
  ready: boolean
  hasStore?: boolean
  agency?: boolean
  language?: string
  costs?: { review: number; apply: number }
  review?: { id: string; createdAt: string; status: 'running' | 'done' | 'failed'; summary: string; adsBrief: AdsBrief | null; error: string | null } | null
  actions?: Action[]
}

export interface QgentApplied {
  title: string
  undo: boolean
  versionNo: number
  deploymentId: string | null
  previewUrl: string | null
  staged: boolean
}

interface Props {
  projectId: string
  /** Live store: changes become a draft until Publish. */
  draftMode: boolean
  /** A change was saved as a new draft version (and a build may have started). */
  onApplied: (r: QgentApplied) => void
  /** Credits changed (review or apply charged / refunded). */
  onBalanceRefresh: () => void
}

const QADS_DRAFT_KEY = 'qads:draft:v1'
const QADS_LANGS = new Set(['cs', 'en', 'sk', 'de'])


const SEVERITY: Record<Action['severity'], { text: string; c: string }> = {
  high: { text: 'Important', c: 'peach' },
  medium: { text: 'Worth fixing', c: 'yellow' },
  low: { text: 'Polish', c: 'blue' },
}

const STATUS_TEXT: Record<Status, string> = {
  proposed: 'Waiting for you',
  advice: 'Advice',
  applied: 'Done',
  rejected: 'Left as it was',
  reverted: 'Undone',
  failed: 'Did not work',
  stale: 'Outdated',
}

async function fetchState(projectId: string): Promise<{ state: State } | { error: string }> {
  try {
    const r = await fetch(`/api/projects/${projectId}/qgent`)
    const d = await r.json().catch(() => ({}))
    return r.ok ? { state: d as State } : { error: d.error ?? 'Could not load the review.' }
  } catch {
    return { error: 'Could not load the review. Check your connection.' }
  }
}

const credits = (n: number) => `${n} credit${n === 1 ? '' : 's'}`
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

export function QgentPanel({ projectId, draftMode, onApplied, onBalanceRefresh }: Props) {
  const [state, setState] = useState<State | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // Second confirmation for money-related changes: action id → reasons from the server.
  const [moneyConfirm, setMoneyConfirm] = useState<{ id: string; reasons: string[]; checked: boolean } | null>(null)
  const [showLog, setShowLog] = useState(false)

  const apply = (r: { state: State } | { error: string }) => {
    if ('state' in r) { setState(r.state); setLoadError(null) } else setLoadError(r.error)
  }
  const load = useCallback(async () => apply(await fetchState(projectId)), [projectId])

  useEffect(() => {
    let cancelled = false
    fetchState(projectId).then((r) => { if (!cancelled) apply(r) })
    return () => { cancelled = true }
  }, [projectId])

  // Another tab (or a reload) may have a review running: poll until it is done.
  const running = reviewing || state?.review?.status === 'running'
  useEffect(() => {
    if (!running || reviewing) return
    const t = setInterval(() => { void load() }, 8000)
    return () => clearInterval(t)
  }, [running, reviewing, load])

  async function review() {
    if (running) return
    setReviewing(true)
    setNotice(null)
    try {
      const r = await fetch(`/api/projects/${projectId}/qgent/review`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setNotice({ kind: 'error', text: d.error ?? 'The review failed.' })
      else setNotice({ kind: 'ok', text: d.findings ? `We found ${d.findings} thing${d.findings === 1 ? '' : 's'} to look at.` : 'We found nothing to fix.' })
    } catch {
      setNotice({ kind: 'error', text: 'The review was interrupted. Check your connection and try again.' })
    } finally {
      setReviewing(false)
      onBalanceRefresh()
      await load()
    }
  }

  async function act(a: Action, op: 'apply' | 'reject' | 'revert', confirmSensitive = false) {
    setBusy(a.id)
    setNotice(null)
    try {
      const r = await fetch(`/api/projects/${projectId}/qgent/actions/${a.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op, confirmSensitive }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 409 && d.needsSensitiveConfirm) {
        setMoneyConfirm({ id: a.id, reasons: Array.isArray(d.reasons) ? d.reasons : a.sensitiveReasons, checked: false })
        return
      }
      if (!r.ok) {
        setNotice({ kind: 'error', text: d.error ?? 'That did not work.' })
      } else if (op !== 'reject') {
        setMoneyConfirm(null)
        onApplied({ title: a.title, undo: op === 'revert', versionNo: d.versionNo, deploymentId: d.deploymentId ?? null, previewUrl: d.previewUrl ?? null, staged: !!d.staged })
        setNotice({
          kind: 'ok',
          text: op === 'revert'
            ? `Taken back. Saved as version ${d.versionNo}.`
            : `Done, version ${d.versionNo}${d.charged ? ` (${credits(d.charged)})` : ''}.${draftMode ? ' Shoppers see it once you publish.' : ''}`,
        })
      }
      if (op !== 'reject') onBalanceRefresh()
    } catch {
      setNotice({ kind: 'error', text: 'That did not work. Please check your connection.' })
    } finally {
      setBusy(null)
      await load()
    }
  }

  function toQads(brief: AdsBrief, p: { name: string; description: string }) {
    const extra = [brief.audience && `Audience: ${brief.audience}`, brief.tone && `Tone: ${brief.tone}`].filter(Boolean).join('\n')
    const draft = {
      productName: p.name.slice(0, 120),
      productDescription: [p.description, extra].filter(Boolean).join('\n\n').slice(0, 2000),
      projectId,
      ...(state?.language && QADS_LANGS.has(state.language) ? { language: state.language } : {}),
    }
    try { sessionStorage.setItem(QADS_DRAFT_KEY, JSON.stringify(draft)) } catch {}
    window.location.assign('/qads')
  }

  if (loadError && !state) return <p className="q-note" data-c="err" style={{ margin: '0 18px' }}>{loadError}</p>
  if (!state) return <p className="st-dim" style={{ padding: '0 18px' }}>Loading…</p>
  if (!state.ready) return <p className="q-note" style={{ margin: '0 18px' }}>The review isn&apos;t switched on yet. Please try again later.</p>

  const actions = state.actions ?? []
  const latestId = state.review?.id ?? null
  const current = actions.filter((a) => a.reviewId === latestId && latestId)
  const order: Status[] = ['proposed', 'advice', 'applied', 'reverted', 'failed', 'stale', 'rejected']
  current.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
  const costText = state.agency ? 'in your Agency plan' : credits(state.costs?.review ?? 2)
  const applyCost = state.agency ? 0 : state.costs?.apply ?? 1

  return (
    <div className="st-scroll">
      <div className="st-cards">
        <section className="st-card" data-c="yellow">
          {running ? (
            <div className="q-wait st-wait" style={{ padding: '6px 0' }} aria-live="polite">
              <Bag color="green" size={104} />
              <h3 className="q-h3">Going through your store…</h3>
              <p>Pages, products, links, words and search. It takes a minute or two.</p>
            </div>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.5 }}>
                We read your store page by page and suggest fixes. You see each change first and nothing happens until you say yes.
              </p>
              <div className="q-row">
                <button type="button" className="q-btn" onClick={review} disabled={!state.hasStore}>{state.review ? 'Review it again' : 'Review my store'}</button>
                <span className="st-dim">{costText}, about 2 minutes</span>
              </div>
              {!state.hasStore && <p className="st-dim">Build your store first.</p>}
            </>
          )}
        </section>

        {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className="q-note" data-c={notice.kind === 'error' ? 'err' : 'ok'}>{notice.text}</p>}

        {state.review && state.review.status !== 'running' && (
          <div>
            <h3 className="q-h3">Last review, {when(state.review.createdAt)}</h3>
            {state.review.status === 'failed'
              ? <p className="st-dim" data-err>{state.review.error ?? 'The review did not finish.'}</p>
              : state.review.summary && <p className="st-dim" style={{ marginTop: 4 }}>{state.review.summary}</p>}
          </div>
        )}

        {current.map((a) => (
          <Finding
            key={a.id}
            a={a}
            busy={busy === a.id}
            applyCost={applyCost}
            money={moneyConfirm?.id === a.id ? moneyConfirm : null}
            onMoneyCheck={(checked) => setMoneyConfirm((m) => (m && m.id === a.id ? { ...m, checked } : m))}
            onMoneyCancel={() => setMoneyConfirm(null)}
            onApply={(sensitiveOk) => act(a, 'apply', sensitiveOk)}
            onReject={() => act(a, 'reject')}
            onRevert={() => act(a, 'revert')}
          />
        ))}

        {state.review?.status === 'done' && state.review.adsBrief && state.review.adsBrief.products.length > 0 && (
          <section className="st-card" data-c="lilac">
            <h3 className="q-h3">Make an ad from it</h3>
            <p className="st-dim">Pick a product. Its words are filled in, you add the photo.</p>
            <div className="st-chips">
              {state.review.adsBrief.products.slice(0, 6).map((p) => (
                <button key={p.name} type="button" title={p.description || undefined} onClick={() => toQads(state.review!.adsBrief!, p)} className="q-btn q-btn-gl">{p.name}</button>
              ))}
            </div>
          </section>
        )}

        {actions.length > 0 && (
          <div>
            <button type="button" onClick={() => setShowLog((v) => !v)} aria-expanded={showLog} className="st-link">
              {showLog ? 'Hide the history' : `Show the history (${actions.length})`}
            </button>
            {showLog && (
              <ol className="st-hist">
                {actions.map((a) => (
                  <li key={a.id}>
                    <time>{when(a.revertedAt ?? a.confirmedAt ?? a.createdAt)}</time>
                    <span>
                      <b>{a.title}</b>
                      {STATUS_TEXT[a.status]}
                      {a.status === 'applied' && a.appliedVersionNo ? `, version ${a.appliedVersionNo}` : ''}
                      {a.status === 'reverted' && a.revertedVersionNo ? `, version ${a.revertedVersionNo}` : ''}
                      {a.creditsCharged ? `, ${credits(a.creditsCharged)}` : ''}
                      {a.sensitiveConfirmedAt ? ', the price change was confirmed on its own' : ''}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Finding({ a, busy, applyCost, money, onMoneyCheck, onMoneyCancel, onApply, onReject, onRevert }: {
  a: Action
  busy: boolean
  applyCost: number
  money: { reasons: string[]; checked: boolean } | null
  onMoneyCheck: (checked: boolean) => void
  onMoneyCancel: () => void
  onApply: (sensitiveOk: boolean) => void
  onReject: () => void
  onRevert: () => void
}) {
  const [open, setOpen] = useState(a.status === 'proposed')
  const sev = SEVERITY[a.severity]
  const muted = a.status === 'rejected' || a.status === 'stale' || a.status === 'reverted'
  return (
    <section className="st-card" data-dim={muted || undefined}>
      <div className="st-chips">
        <span className="q-tag" data-c={sev.c}>{sev.text}</span>
        {a.area && <span className="q-tag">{a.area}</span>}
        {a.status !== 'proposed' && a.status !== 'advice' && <span className="q-tag" data-c={a.status === 'applied' ? 'green' : undefined}>{STATUS_TEXT[a.status]}</span>}
      </div>
      <h3 className="q-h3">{a.title}</h3>
      {a.why && <p className="st-dim">{a.why}</p>}

      {a.status === 'proposed' && a.sensitiveReasons.length > 0 && (
        <p className="q-note" data-c="warn">It touches money: {a.sensitiveReasons.join(', ')}. We will ask you once more.</p>
      )}

      {a.hunks.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="st-link">{open ? 'Hide the change' : 'Show the change'}</button>
          {open && <Diff hunks={a.hunks} />}
        </>
      )}

      {a.status === 'advice' && <p className="st-dim">This one needs you. Change it in the chat or with Edit visually.</p>}
      {(a.status === 'stale' || a.status === 'failed') && a.error && <p className="st-dim">{a.error}</p>}
      {a.status === 'applied' && <p className="st-dim">{a.appliedVersionNo ? `Version ${a.appliedVersionNo}, ` : ''}{when(a.confirmedAt)}</p>}
      {a.status === 'reverted' && <p className="st-dim">{a.revertedVersionNo ? `Version ${a.revertedVersionNo}, ` : ''}{when(a.revertedAt)}</p>}

      {money ? (
        <div role="group" aria-label="Confirm a change that touches money" className="q-note" data-c="warn">
          <b>This change {money.reasons.join(', ')}.</b>
          <label className="st-check">
            <input type="checkbox" checked={money.checked} onChange={(e) => onMoneyCheck(e.target.checked)} /> I looked at it and I want it
          </label>
          <div className="q-row" style={{ justifyContent: 'flex-start' }}>
            <button type="button" disabled={!money.checked || busy} onClick={() => onApply(true)} className="q-btn q-btn-s">{busy ? 'Changing…' : 'Yes, change it'}</button>
            <button type="button" onClick={onMoneyCancel} className="q-btn q-btn-gl q-btn-s">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="q-row" style={{ justifyContent: 'flex-start' }}>
          {a.status === 'proposed' && (
            <button type="button" disabled={busy} onClick={() => onApply(false)} className="q-btn q-btn-s">{busy ? 'Fixing…' : `Fix it${applyCost ? `, ${credits(applyCost)}` : ''}`}</button>
          )}
          {(a.status === 'proposed' || a.status === 'advice') && <button type="button" disabled={busy} onClick={onReject} className="q-btn q-btn-gl q-btn-s">No, thanks</button>}
          {a.status === 'applied' && <button type="button" disabled={busy} onClick={onRevert} className="q-btn q-btn-gl q-btn-s">{busy ? 'Undoing…' : 'Undo'}</button>}
        </div>
      )}
    </section>
  )
}

function Diff({ hunks }: { hunks: Hunk[] }) {
  return (
    <div className="st-diff">
      {hunks.map((h, i) => (
        <div key={i}>
          <p>{h.path}, line {h.line}</p>
          {h.lines.map((l, j) => (
            <div key={j} data-t={l.t === '+' ? 'add' : l.t === '-' ? 'del' : undefined}>
              <i aria-hidden="true">{l.t}</i>
              <span className="vh">{l.t === '+' ? 'added: ' : l.t === '-' ? 'removed: ' : ''}</span>
              {l.text || ' '}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
