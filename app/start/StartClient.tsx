'use client'

// The onboarding wizard (/start, lib/onboarding/model.ts): three steps with a progress bar —
// who you are, what you want to do first, one short input — then the visitor lands in the module
// with that input already filled. Signed out, the answers wait in localStorage while they sign up
// (/signup → /start?resume=1) and the wizard finishes by itself on the way back.

import { Account } from '@/components/cream/Account'
import { Bag } from '@/components/cream/Bag'
import { LangMemo } from '@/components/cream/LangMemo'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Brand } from '@/components/shell/Brand'
import { CREDIT_COSTS } from '@/lib/config'
import { freeNote, type FreeGoal } from '@/lib/free-credits'
import { siteHref } from '@/lib/domains'
import type { SiteLang } from '@/lib/site-lang'
import { START_COPY } from './copy'
import {
  EMPTY, LIMITS, PENDING_KEY, PENDING_MAX_AGE_MS, STEPS,
  adKindsFor, destination, detailReady, goalsFor, normalizeUrl, parseAnswers, startStep,
  PERSONAS, type Answers, type GoalId, type PersonaId,
} from '@/lib/onboarding/model'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './start.css'

export interface StartStore { id: string; name: string }

interface Props {
  signedIn: boolean
  stores: StartStore[]
  initialPersona: PersonaId | null
  initialGoal: GoalId | null
  /** The store brief typed on the website (/start?goal=new&brief=…): the wizard opens on it, filled. */
  initialBrief?: string
  /** Opened from a website link with the answers in the URL. */
  fromLink: boolean
  /** Back from sign-up: finish with the answers kept in localStorage. */
  resume: boolean
  /** The language the visitor picked (lib/quante-lang.ts), kept through sign-up. */
  locale?: SiteLang
  /** A store address handed over from the website's hero (/start?goal=scan&url=…). */
  initialUrl?: string
}

const PERSONA_BAG = { business: 'orange', creator: 'pink', agency: 'blue' } as const
/** Our glass pieces (public/home); a store that moves in walks over by itself. */
const GOAL_ART: Record<GoalId, { src: string; paper: string }> = {
  ads: { src: 'i-ads', paper: 'blue' },
  scan: { src: 'walk-orange', paper: 'yellow' },
  new: { src: 'i-studio', paper: 'green' },
  edit: { src: 'i-edit', paper: 'yellow' },
  review: { src: 'i-audit', paper: 'pink' },
}

type Copy = (typeof START_COPY)[SiteLang]

/** What happens right after the click — said honestly, before anything is spent. */
function nextNote(a: Answers, signedIn: boolean, c: Copy): string {
  if (!a.goal) return ''
  const own = c.next[a.goal === 'ads' && a.adKind === 'plan' ? 'plan' : a.goal]
  return signedIn || a.goal === 'edit' || a.goal === 'review' ? own : c.account(CREDIT_COSTS.welcome_grant) + own
}

function readPending(): Answers | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as { at?: number; answers?: unknown }
    if (typeof p.at !== 'number' || Date.now() - p.at > PENDING_MAX_AGE_MS) {
      localStorage.removeItem(PENDING_KEY)
      return null
    }
    const a = parseAnswers(p.answers)
    // (a brief handed over from the website has a goal but no persona yet)
    return a.goal ? a : null
  } catch {
    return null
  }
}

async function save(body: object) {
  try {
    await fetch('/api/onboarding', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {}
}

export function StartClient({ signedIn, stores, initialPersona, initialGoal, initialBrief = '', fromLink, resume, locale = 'en', initialUrl = '' }: Props) {
  const c = START_COPY[locale]
  const hasStore = stores.length > 0
  const usableGoal = initialGoal && goalsFor(initialPersona, hasStore).some((g) => g.id === initialGoal) ? initialGoal : null
  const [answers, setAnswers] = useState<Answers>(() => ({
    ...EMPTY,
    persona: initialPersona,
    goal: usableGoal,
    storeBrief: usableGoal === 'new' ? initialBrief : '',
    url: usableGoal === 'scan' ? initialUrl : '',
    projectId: stores.length === 1 ? stores[0].id : null,
  }))
  // A website link with answers jumps ahead; a plain visit (or "Guide me") starts at the top.
  const [step, setStep] = useState(() => (fromLink ? startStep({ persona: initialPersona, goal: usableGoal }, !!initialBrief || !!initialUrl) : 0))
  const [going, setGoing] = useState(false)
  const [urlTouched, setUrlTouched] = useState(false)
  const headRef = useRef<HTMLHeadingElement | null>(null)

  const set = (patch: Partial<Answers>) => setAnswers((a) => ({ ...a, ...patch }))
  const goals = useMemo(() => goalsFor(answers.persona, hasStore), [answers.persona, hasStore])
  const kinds = useMemo(() => adKindsFor(hasStore), [hasStore])
  const ex = c.examples[answers.persona ?? 'business']
  const ready = detailReady(answers, hasStore)

  // Each step's heading takes the focus, so a screen reader hears the new question.
  useEffect(() => {
    if (going) return
    headRef.current?.focus({ preventScroll: true })
  }, [step, going])

  async function finish(a: Answers) {
    const dest = destination(a)
    setGoing(true)
    if (!signedIn) {
      try { localStorage.setItem(PENDING_KEY, JSON.stringify({ at: Date.now(), answers: a })) } catch {}
      window.location.assign(`/signup?redirect_url=${encodeURIComponent('/start?resume=1')}`)
      return
    }
    await save({ ...a, skipped: false })
    try {
      for (const d of dest.drafts) sessionStorage.setItem(d.key, d.value)
      localStorage.removeItem(PENDING_KEY)
    } catch {}
    window.location.assign(dest.href)
  }

  // Back from sign-up with answers waiting: save them and go on, no second click.
  useEffect(() => {
    if (!resume || !signedIn) return
    const pending = readPending()
    if (!pending) return
    const t = setTimeout(() => void finish(pending), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function skip() {
    if (!signedIn) {
      window.location.assign(siteHref('/'))
      return
    }
    setGoing(true)
    await save({ persona: answers.persona, goal: null, skipped: true })
    window.location.assign('/dashboard')
  }

  const pickPersona = (persona: PersonaId) => {
    set({ persona })
    // A goal handed over by a website link stays: go straight to its input.
    setStep(answers.goal && fromLink ? 2 : 1)
  }
  const pickGoal = (goal: GoalId) => {
    set({ goal })
    setStep(2)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (ready && !going) void finish(answers)
  }

  const urlBad = answers.goal === 'scan' && urlTouched && answers.url.trim() !== '' && !normalizeUrl(answers.url)
  const title = step === 2 && answers.goal ? c.detail[answers.goal] : c.titles[step === 0 ? 0 : 1]

  const goalCard = (id: GoalId, free: boolean) => (
    <button key={id} type="button" className="qo-card" data-c={GOAL_ART[id].paper} aria-pressed={answers.goal === id} onClick={() => pickGoal(id)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="qo-art"><img src={`/home/${GOAL_ART[id].src}.webp`} alt="" width={92} height={86} /></span>
      <span className="qo-tx"><b>{c.goal[id].label}</b><span>{c.goal[id].text}</span>{free && <small>{freeNote(id as FreeGoal, locale)}</small>}</span>
    </button>
  )

  return (
    <div className="ad hr" lang={locale}>
    <div className="hq qo">
      <LangMemo lang={locale} />

      <header className="qo-top">
        <Link href={signedIn ? '/dashboard' : siteHref('/')} className="qo-brand" aria-label="AssetraDigital"><Brand /></Link>
        {/* Signed out: the promise comes before any price (owner 2026-12-23) — the homepage's coin and
            what a new account really gets (app/api/credits/welcome-grant.ts: once, after the e-mail is confirmed). */}
        {!signedIn && (
          <p className="qo-coin">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small still, same file as the homepage */}
            <img src="/home/coin.webp" alt="" width={40} height={44} />
            <span><b>{c.freeCoin(CREDIT_COSTS.welcome_grant)}</b> {c.freeCoinWhen}</span>
          </p>
        )}
        <div className="qo-who">
          <button type="button" className="q-btn q-btn-gl q-btn-s" onClick={() => void skip()} disabled={going}>{signedIn ? c.skip : c.close}</button>
          {signedIn && <div className="cm cm-part"><Account lang={locale} /></div>}
        </div>
      </header>

      <main className="qo-main">
        {going ? (
          <div className="qo-step qo-going" role="status">
            <Bag size={150} color={PERSONA_BAG[answers.persona ?? 'business']} />
            <p className="qo-h1">{signedIn ? c.going : c.creatingAccount}</p>
          </div>
        ) : (
          <div className="qo-step" key={step}>
            <ol className="qo-dots" aria-label={c.step(step + 1, STEPS.length)}>
              {STEPS.map((s, i) => <li key={s} data-state={i < step ? 'done' : i === step ? 'now' : undefined} />)}
            </ol>
            <h1 className="qo-h1" tabIndex={-1} ref={headRef}>{title}</h1>

            {step === 0 && (
              <div className="qo-cards">
                {PERSONAS.map((p) => (
                  <button key={p.id} type="button" className="qo-card" data-c={{ business: 'yellow', creator: 'green', agency: 'pink' }[p.id]} aria-pressed={answers.persona === p.id} onClick={() => pickPersona(p.id)}>
                    <span className="qo-art"><Bag size={86} color={PERSONA_BAG[p.id]} /></span>
                    <span className="qo-tx"><b>{c.persona[p.id].label}</b><span>{c.persona[p.id].text}</span></span>
                  </button>
                ))}
              </div>
            )}

            {step === 1 && (
              <>
                <div className="qo-cards">{goals.filter((g) => !('needsStore' in g)).map((g) => goalCard(g.id, true))}</div>
                {goals.some((g) => 'needsStore' in g) && (
                  <>
                    <h2 className="qo-sec">{c.forStore}</h2>
                    <div className="qo-cards" data-two>{goals.filter((g) => 'needsStore' in g).map((g) => goalCard(g.id, false))}</div>
                  </>
                )}
              </>
            )}

            {step === 2 && (
              <form className="qo-form" onSubmit={submit}>
                {answers.goal === 'ads' && (
                  <>
                    <div className="qo-kinds" role="radiogroup" aria-label={c.kindLabel}>
                      {kinds.map((k) => (
                        <button key={k.id} type="button" role="radio" aria-checked={answers.adKind === k.id} onClick={() => set({ adKind: k.id })}>
                          <b>{c.kind[k.id].label}</b>
                          <span>{c.kind[k.id].text}</span>
                        </button>
                      ))}
                    </div>
                    {answers.adKind === 'plan' ? (
                      <StorePicker stores={stores} value={answers.projectId} onPick={(projectId) => set({ projectId })} label={c.planFor} empty={c.noStore} untitled={c.untitled} />
                    ) : (
                      <>
                        <label className="qo-lab">{c.product}
                          <input className="qo-in" value={answers.productName} maxLength={LIMITS.name} placeholder={ex.product}
                            autoComplete="off" onChange={(e) => set({ productName: e.currentTarget.value })} autoFocus />
                        </label>
                        <label className="qo-lab"><span>{c.goodAt} <i>{c.optional}</i></span>
                          <textarea className="qo-in" rows={3} value={answers.productDescription} maxLength={LIMITS.description}
                            placeholder={c.descPh} onChange={(e) => set({ productDescription: e.currentTarget.value })} />
                        </label>
                      </>
                    )}
                  </>
                )}

                {answers.goal === 'scan' && (
                  <>
                    <label className="qo-lab">{c.storeAddress}
                      <input className="qo-in" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false}
                        placeholder={c.urlPh} value={answers.url} maxLength={LIMITS.url} aria-invalid={urlBad || undefined}
                        onChange={(e) => set({ url: e.currentTarget.value })} onBlur={() => setUrlTouched(true)} autoFocus />
                    </label>
                    {urlBad ? <p className="qo-hint" data-err role="alert">{c.urlBad}</p> : <p className="qo-hint">{c.platforms}</p>}
                  </>
                )}

                {answers.goal === 'new' && (
                  <>
                    <label className="qo-lab">{c.describe}
                      <textarea className="qo-in" rows={4} value={answers.storeBrief} maxLength={LIMITS.brief}
                        placeholder={ex.brief} onChange={(e) => set({ storeBrief: e.currentTarget.value })} autoFocus />
                    </label>
                    {!answers.storeBrief.trim() && <button type="button" className="q-btn q-btn-gl q-btn-s qo-ex" onClick={() => set({ storeBrief: ex.brief })}>{c.useExample}</button>}
                  </>
                )}

                {(answers.goal === 'edit' || answers.goal === 'review') && (
                  <StorePicker stores={stores} value={answers.projectId} onPick={(projectId) => set({ projectId })} label={c.yourStores} empty={c.noStore} untitled={c.untitled} />
                )}

                <p className="qo-note">{nextNote(answers, signedIn, c)}</p>
                <div className="qo-go">
                  <button type="button" className="q-btn q-btn-gl" onClick={() => setStep(1)}>{c.back}</button>
                  <button type="submit" className="q-btn" disabled={!ready}>{signedIn && answers.goal ? c.cta[answers.goal] : c.createAndGo}</button>
                </div>
              </form>
            )}

            {step === 1 && <button type="button" className="q-btn q-btn-gl q-btn-s qo-back" onClick={() => setStep(0)}>{c.back}</button>}
            {step === 0 && !signedIn && (
              <p className="qo-foot">{c.haveAccount} <Link href={`/login?redirect_url=${encodeURIComponent('/start')}`}>{c.signIn}</Link></p>
            )}
          </div>
        )}
      </main>
    </div>
    </div>
  )
}

function StorePicker({ stores, value, onPick, label, empty, untitled }: { stores: StartStore[]; value: string | null; onPick: (id: string) => void; label: string; empty: string; untitled: string }) {
  if (!stores.length) return <p className="qo-note">{empty}</p>
  return (
    <fieldset className="qo-stores">
      <legend className="qo-lab">{label}</legend>
      {stores.map((s) => (
        <label key={s.id} data-on={value === s.id || undefined}>
          <input type="radio" name="qo-store" value={s.id} checked={value === s.id} onChange={() => onPick(s.id)} />
          <span>{s.name || untitled}</span>
        </label>
      ))}
    </fieldset>
  )
}
