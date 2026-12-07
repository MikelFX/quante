'use client'

// Qads Editor UI (lib/qads/edit, owner 2026-12-06): in the studio sheet the user writes what should
// change and may tap the spot on the big picture on the left (for a video, the paused time goes with
// the wish). Claude answers a plan with its price; nothing changes and nothing is charged until
// "Apply". The result is a new version next to the original. Example wishes show what it can do.
// Phase 2: an AI change inside a video — the plan shows its two steps (a quick 480p draft now, the
// 1080p final of the same change later) with both prices, and whether the voice-over comes along.

import { useState } from 'react'
import { ArrowRight, Captions, Crop, Crosshair, Gauge, ImageIcon, Scissors, Sparkles, Type, X, type LucideIcon } from 'lucide-react'
import type { DroppedCode, EditPlan, EditStep } from '@/lib/qads/edit/model'
import { Field } from './QadsKit'

export interface EditPoint { x: number; y: number }

const POS: Record<string, string> = {
  'top-left': 'top left', top: 'top', 'top-right': 'top right', left: 'left', center: 'centre', right: 'right',
  'bottom-left': 'bottom left', bottom: 'bottom', 'bottom-right': 'bottom right',
}
const STYLE: Record<string, string> = { headline: 'title', badge: 'badge', caption: 'small line', cta: 'call to action' }

export function stepLabel(s: EditStep, kind: 'image' | 'video' = 'image'): string {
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
    case 'aiEdit': return kind === 'video' ? 'AI change in the whole video' : 'AI change inside the photo'
  }
}

const STEP_ICON: Record<EditStep['op'], LucideIcon> = {
  text: Type, captions: Captions, logo: ImageIcon, reframe: Crop, trim: Scissors, speed: Gauge, aiEdit: Sparkles,
}

const DROPPED: Record<DroppedCode, string> = {
  video_ai: 'AI changes inside a video work on the original ad video — not on one with added text, nor on a talking Character. Text, captions, logo, crop, trim and speed work here.',
  ai_alone: 'An AI change goes on its own. Add text or a logo as the next edit.',
  no_logo: 'This store has no logo in its brand kit yet (Dashboard → Brand kit).',
  photo_timing: 'Photos have no timeline — captions, trim and speed are for videos.',
  too_many: 'Only the first few steps were kept.',
  invalid: 'Part of the wish could not be turned into a step.',
}

/** What the editor can do, as one-tap wishes. */
const EXAMPLES: Record<'image' | 'video' | 'aiVideo', string[]> = {
  aiVideo: ['Put the background in a bright kitchen', 'Make it a cosy evening with warm lights', 'Add “−20 % today” top right', 'Store logo bottom right', 'Keep only the first 6 seconds'],
  video: ['Add “−20 % today” top right', 'Store logo bottom right', 'Crop to 1:1 for the feed', 'Keep only the first 6 seconds', 'Big title “New” at the start'],
  image: ['Remove the clutter in the background', 'Make the light warmer', 'Add a “Bestseller” badge top left', 'Store logo bottom right', 'Crop to 4:5'],
}

/** What the server says about an AI change inside a video, next to the plan. */
interface AiVideoQuote { finalCredits: number; billedSeconds: number; voiceCarried: boolean; voiceCredits: number }

type Phase = 'idle' | 'planning' | 'planned' | 'applying'

export function EditStudio({
  generationId, itemId, voiceoverId, kind, aiVideo = false, agency, point, onPick, picking, onClearPoint, currentTime, onApplied,
}: {
  generationId: string
  itemId: string
  voiceoverId: string | null
  kind: 'image' | 'video'
  /** An AI change inside this video is possible. */
  aiVideo?: boolean
  agency: boolean
  point: EditPoint | null
  picking: boolean
  onPick: () => void
  onClearPoint: () => void
  currentTime: () => number | null
  onApplied: (credits: number) => void
}) {
  const [wish, setWish] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<{ plan: EditPlan; credits: number; durationSeconds: number; video: AiVideoQuote | null } | null>(null)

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
      const video: AiVideoQuote | null = typeof data.finalCredits === 'number'
        ? { finalCredits: data.finalCredits, billedSeconds: Number(data.billedSeconds ?? 0), voiceCarried: data.voiceCarried === true, voiceCredits: Number(data.voiceCredits ?? 0) }
        : null
      setPlan({ plan: data.plan as EditPlan, credits: Number(data.credits ?? 1), durationSeconds: Number(data.durationSeconds ?? 0), video })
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
  const aiVid = ai && kind === 'video' ? plan?.video ?? null : null
  const planned = (phase === 'planned' || phase === 'applying') && plan
  const examples = EXAMPLES[kind === 'video' && aiVideo ? 'aiVideo' : kind]

  return (
    <>
      <div className="qy-body">
        {!planned ? (
          <>
            <Field label="What should change?" htmlFor={`qe-w-${itemId}`}>
              <textarea
                id={`qe-w-${itemId}`}
                className="qv-text"
                value={wish}
                onChange={(e) => setWish(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void makePlan() }}
                placeholder={kind === 'video'
                  ? aiVideo
                    ? 'e.g. put the background in a bright kitchen — or add “−20 % today” top right'
                    : 'e.g. add “−20 % today” top right and “Buy at shop.cz” at the end'
                  : 'e.g. remove the mug on the right, make the light warmer'}
                rows={4}
                maxLength={500}
                disabled={busy}
              />
            </Field>
            <div className="qe-ex" role="group" aria-label="Examples">
              {examples.map(x => (
                <button key={x} type="button" onClick={() => setWish(w => (w.trim() ? `${w.trim()}, ${x.charAt(0).toLowerCase()}${x.slice(1)}` : x))} disabled={busy}>{x}</button>
              ))}
            </div>
            <div className="qe-where">
              <button type="button" className={'qe-pin' + (picking ? ' on' : '') + (point ? ' set' : '')} onClick={point ? onClearPoint : onPick} aria-pressed={picking || !!point} disabled={busy}>
                <Crosshair aria-hidden="true" />
                <span><b>{point ? 'Spot marked' : picking ? 'Tap the spot on the picture' : 'Mark the spot'}</b><small>{point ? 'Tap to clear it' : 'Optional — where the change goes'}</small></span>
                {point && <X className="qe-clear" aria-hidden="true" />}
              </button>
              {kind === 'video' && <p className="qe-time">Pause the video where you mean it — that moment goes with the wish.</p>}
            </div>
          </>
        ) : (
          <div className="qe-plan">
            <p className="qk-label">The plan</p>
            {plan.plan.summary && <p className="qe-sum">{plan.plan.summary}</p>}
            <ol className="qe-steps">
              {plan.plan.steps.map((s, i) => {
                const Icon = STEP_ICON[s.op]
                return <li key={i}><span className="qe-ic" aria-hidden="true"><Icon /></span>{stepLabel(s, kind)}</li>
              })}
            </ol>
            {aiVid && <DraftFlow quote={aiVid} draftCredits={plan.credits - (aiVid.voiceCarried ? aiVid.voiceCredits : 0)} agency={agency} />}
            {plan.plan.dropped.map((d) => <p key={d} className="qe-note">{DROPPED[d]}</p>)}
            {ai && (kind === 'video'
              ? <p className="qe-note">AI makes the whole clip again with your change: the motion and camera stay, small details can shift. The original stays.</p>
              : <p className="qe-note">An AI change is a new picture: it can touch a little more than asked. The original stays.</p>)}
            {aiVid?.voiceCarried && <p className="qe-note info">Your voice-over and captions come along onto the new video{agency ? '' : ` (+${aiVid.voiceCredits} cr, in the price)`}.</p>}
          </div>
        )}
        {error && <p className="qv-err" role="alert">{error}</p>}
      </div>
      <div className="qy-foot">
        {!planned ? (
          <>
            <button type="button" className="qz-go qy-go" onClick={() => void makePlan()} disabled={busy || wish.trim().length < 2}>
              {phase === 'planning' ? 'Planning…' : 'Plan the edit'}
              <span className="cr">free</span>
            </button>
            <p className="qy-foot-n">You see the steps and the price before anything changes.</p>
          </>
        ) : (
          <>
            <div className="qy-foot-row">
              <button type="button" className="qz-b" onClick={() => { setPhase('idle'); setPlan(null) }} disabled={phase === 'applying'}>Change the wish</button>
              <button type="button" className="qz-go qy-go" onClick={() => void apply()} disabled={phase === 'applying'}>
                {phase === 'applying' ? (ai ? 'Starting…' : 'Editing…') : aiVid ? 'Make the draft' : 'Apply'}
                <span className="cr">{agency ? 'Included' : `${plan.credits} cr`}</span>
              </button>
            </div>
            <p className="qy-foot-n">{aiVid ? 'The draft appears next to the original in 1–3 minutes.' : 'The edited version appears next to the original.'}</p>
          </>
        )}
      </div>
    </>
  )
}

/** An AI change inside a video, as the two steps it takes — so the price of each is plain before Apply. */
function DraftFlow({ quote, draftCredits, agency }: { quote: AiVideoQuote; draftCredits: number; agency: boolean }) {
  return (
    <div className="qe-flow" role="group" aria-label="How an AI change of a video works">
      <div className="qe-flow-s on">
        <span className="qe-flow-k">1 · now</span>
        <b>Quick draft</b>
        <small>480p · {quote.billedSeconds} s · see the change</small>
        <span className="qe-flow-cr">{agency ? 'Included' : `${draftCredits} cr`}</span>
      </div>
      <ArrowRight className="qe-flow-a" aria-hidden="true" />
      <div className="qe-flow-s">
        <span className="qe-flow-k">2 · if you like it</span>
        <b>1080p final</b>
        <small>the same change and motion, sharp</small>
        <span className="qe-flow-cr">{agency ? 'Included' : `${quote.finalCredits} cr`}</span>
      </div>
    </div>
  )
}
