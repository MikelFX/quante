'use client'

// Qads Editor UI (lib/qads/edit, owner 2026-12-06): under a finished photo or video the user writes
// what should change and may tap the spot. Claude answers a plan with its price; nothing changes
// and nothing is charged until "Apply". The result is a new version next to the original.

import { useState } from 'react'
import { Crosshair, Sparkles, X } from 'lucide-react'
import type { DroppedCode, EditPlan, EditStep } from '@/lib/qads/edit/model'

export interface EditPoint { x: number; y: number }

const POS: Record<string, string> = {
  'top-left': 'top left', top: 'top', 'top-right': 'top right', left: 'left', center: 'centre', right: 'right',
  'bottom-left': 'bottom left', bottom: 'bottom', 'bottom-right': 'bottom right',
}
const STYLE: Record<string, string> = { headline: 'title', badge: 'badge', caption: 'small line', cta: 'call to action' }

export function stepLabel(s: EditStep): string {
  switch (s.op) {
    case 'text': {
      const when = s.start !== undefined ? ` · ${s.start}–${s.end} s` : ''
      return `Text „${s.text}“ · ${STYLE[s.style]} · ${POS[s.position]}${when}`
    }
    case 'captions': return `Captions · ${s.lines.length} ${s.lines.length === 1 ? 'line' : 'lines'}`
    case 'logo': return `Store logo · ${POS[s.position]}`
    case 'reframe': return `Crop to ${s.format}`
    case 'trim': return `Keep ${s.start}–${s.end} s`
    case 'speed': return `Speed ×${s.factor}`
    case 'aiEdit': return 'AI change inside the photo'
  }
}

const DROPPED: Record<DroppedCode, string> = {
  video_ai: 'Changes inside a video are not available yet — text, captions, logo, crop, trim and speed are.',
  ai_alone: 'An AI change of the photo goes on its own. Add text or a logo in the next step.',
  no_logo: 'This store has no logo in its brand kit yet (Dashboard → Brand kit).',
  photo_timing: 'Photos have no timeline — captions, trim and speed are for videos.',
  too_many: 'Only the first few steps were kept.',
  invalid: 'Part of the wish could not be turned into a step.',
}

type Phase = 'idle' | 'planning' | 'planned' | 'applying'

export function EditPanel({
  generationId, itemId, voiceoverId, kind, agency, point, onPick, picking, onClearPoint, currentTime, onApplied, onClose,
}: {
  generationId: string
  itemId: string
  voiceoverId: string | null
  kind: 'image' | 'video'
  agency: boolean
  point: EditPoint | null
  picking: boolean
  onPick: () => void
  onClearPoint: () => void
  currentTime: () => number | null
  onApplied: (credits: number) => void
  onClose: () => void
}) {
  const [wish, setWish] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<{ plan: EditPlan; credits: number; durationSeconds: number } | null>(null)

  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch(`/api/qads/generations/${generationId}/edit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId, ...(voiceoverId ? { voiceoverId } : {}), ...payload }),
    })
    const data = await res.json().catch(() => ({})) as Record<string, unknown>
    return { res, data }
  }

  const makePlan = async () => {
    if (wish.trim().length < 2) return
    setPhase('planning')
    setError(null)
    try {
      const { res, data } = await post({ action: 'plan', instruction: wish.trim(), point, time: kind === 'video' ? currentTime() : null })
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Planning failed. Try again.')
        setPhase('idle')
        return
      }
      setPlan({ plan: data.plan as EditPlan, credits: Number(data.credits ?? 1), durationSeconds: Number(data.durationSeconds ?? 0) })
      setPhase('planned')
    } catch {
      setError('Could not reach the server. Please try again.')
      setPhase('idle')
    }
  }

  const apply = async () => {
    if (!plan) return
    setPhase('applying')
    setError(null)
    try {
      const { res, data } = await post({ action: 'apply', plan: plan.plan, durationSeconds: plan.durationSeconds })
      if (!res.ok) {
        if (data.error === 'billing_hold' || data.code === 'billing_hold') setError('Your account is on a billing hold — contact support.')
        else if (res.status === 402 || data.error === 'insufficient_credits') setError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        else setError(typeof data.error === 'string' ? data.error : 'The edit failed. Please try again.')
        setPhase('planned')
        return
      }
      onApplied(Number(data.credits ?? 0))
      setPlan(null)
      setWish('')
      setPhase('idle')
      onClearPoint()
    } catch {
      setError('Could not reach the server. Please try again.')
      setPhase('planned')
    }
  }

  const busy = phase === 'planning' || phase === 'applying'
  const ai = plan?.plan.steps.some((s) => s.op === 'aiEdit') ?? false

  return (
    <div className="qz-ed" role="group" aria-label="Edit this ad">
      <div className="qz-ed-head">
        <span><Sparkles aria-hidden="true" /> What should change?</span>
        <button type="button" className="qz-ed-x" onClick={onClose} aria-label="Close the editor"><X aria-hidden="true" /></button>
      </div>

      {phase !== 'planned' && phase !== 'applying' ? (
        <>
          <textarea
            className="qz-ed-in"
            value={wish}
            onChange={(e) => setWish(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void makePlan() }}
            placeholder={kind === 'video'
              ? 'e.g. add “−20 % today” top right and “Buy at shop.cz” at the end'
              : 'e.g. remove the mug on the right, make the light warmer'}
            rows={2}
            maxLength={500}
            disabled={busy}
          />
          <div className="qz-ed-row">
            <button type="button" className={'qz-ed-pin' + (picking ? ' on' : '')} onClick={point ? onClearPoint : onPick} aria-pressed={picking || !!point} disabled={busy}>
              <Crosshair aria-hidden="true" />
              {point ? 'Spot marked · clear' : picking ? 'Tap the picture' : 'Mark the spot'}
            </button>
            <button type="button" className="qz-ed-go" onClick={() => void makePlan()} disabled={busy || wish.trim().length < 2}>
              {phase === 'planning' ? 'Planning…' : 'Plan the edit'}
            </button>
          </div>
          {kind === 'video' && <p className="qz-ed-hint">Pause the video where you mean it — the time goes with the wish.</p>}
        </>
      ) : plan && (
        <>
          {plan.plan.summary && <p className="qz-ed-sum">{plan.plan.summary}</p>}
          <ol className="qz-ed-steps">
            {plan.plan.steps.map((s, i) => <li key={i}>{stepLabel(s)}</li>)}
          </ol>
          {plan.plan.dropped.map((d) => <p key={d} className="qz-ed-note">{DROPPED[d]}</p>)}
          {ai && <p className="qz-ed-note">An AI change is a new picture: it can touch a little more than asked. The original stays.</p>}
          <div className="qz-ed-row">
            <button type="button" className="qz-ed-back" onClick={() => { setPhase('idle'); setPlan(null) }} disabled={phase === 'applying'}>Change the wish</button>
            <button type="button" className="qz-ed-go" onClick={() => void apply()} disabled={phase === 'applying'}>
              {phase === 'applying' ? (ai ? 'Starting…' : 'Editing…') : 'Apply'}
              <span className="cr">{agency ? 'Included' : `${plan.credits} cr`}</span>
            </button>
          </div>
        </>
      )}
      {error && <p className="qz-ed-err" role="alert">{error}</p>}
    </div>
  )
}
