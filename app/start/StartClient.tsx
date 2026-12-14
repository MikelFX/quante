'use client'

// The onboarding wizard (/start, lib/onboarding/model.ts): three steps with a progress bar —
// who you are, what you want to do first, one short input — then the visitor lands in the module
// with that input already filled. Signed out, the answers wait in localStorage while they sign up
// (/signup → /start?resume=1) and the wizard finishes by itself on the way back.

import { LangMemo } from '../(site)/_components/quante/LangMemo'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import {
  ArrowLeft, ArrowRight, Bot, Building2, CalendarDays, Check, Clapperboard, Globe, Loader2,
  Megaphone, PenLine, ScanLine, ShoppingBag, Sparkles, Store, UserRound, X,
} from 'lucide-react'
import { HranaLight } from '../(site)/_components/HranaLight'
import { ParticleMode } from '@ad/ui/particles'
import { QuanteBrand } from '@/components/shell/QuanteBrand'
import { CREDIT_COSTS } from '@/lib/config'
import { freeNote, type FreeGoal } from '@/lib/free-credits'
import { quanteHref } from '@/lib/domains'
import type { QuanteLang } from '@/lib/quante-lang'
import { START_COPY } from './copy'
import {
  EMPTY, LIMITS, PENDING_KEY, PENDING_MAX_AGE_MS, STEPS,
  adKindsFor, destination, detailReady, goalsFor, normalizeUrl, parseAnswers, startStep,
  PERSONAS, type AdKind, type Answers, type GoalId, type PersonaId,
} from '@/lib/onboarding/model'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'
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
  /** Czech or English (lib/quante-lang.ts: the Quante page the visitor read, kept through sign-up). */
  locale?: QuanteLang
  /** A store address handed over from the website's hero (/start?goal=scan&url=…). */
  initialUrl?: string
}

const PERSONA_ICON: Record<PersonaId, typeof Store> = { business: Store, creator: Sparkles, agency: Building2 }
const GOAL_ICON: Record<GoalId, typeof Store> = { ads: Megaphone, scan: ScanLine, new: ShoppingBag, edit: PenLine, review: Bot }
const KIND_ICON: Record<AdKind, typeof Store> = { ad: Clapperboard, character: UserRound, plan: CalendarDays }

type Copy = (typeof START_COPY)[QuanteLang]

function detailTitle(a: Answers, c: Copy): string {
  return a.goal ? c.detail[a.goal] : ''
}

function ctaLabel(a: Answers, c: Copy): string {
  if (a.goal === 'ads') return a.adKind === 'plan' ? c.cta.adPlan : a.adKind === 'character' ? c.cta.adCharacter : c.cta.ads
  return a.goal ? c.cta[a.goal] : c.cta.fallback
}

/** What happens right after the click — said honestly, before anything is spent. */
function nextNote(a: Answers, signedIn: boolean, c: Copy): string {
  const account = signedIn ? '' : c.account(CREDIT_COSTS.welcome_grant)
  switch (a.goal) {
    case 'ads': return account + (a.adKind === 'plan' ? c.next.adPlan : c.next.ad)
    case 'scan': return account + c.next.scan
    case 'new': return account + c.next.new
    case 'edit': return c.next.edit
    case 'review': return c.next.review
    default: return account
  }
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
  const [going, setGoing] = useState<string | null>(null)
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
    setGoing(dest.module)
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
      window.location.assign(quanteHref(locale === 'en' ? '/en' : '/quante'))
      return
    }
    setGoing('Dashboard')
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
  const title = step === 2 ? detailTitle(answers, c) : c.titles[step]

  return (
    // „Hrana“ glass, the look of the Quante pages (owner 2026-12-14, CLAUDE.md §13zu): .ad.hr is the studio
    // of light and the glass, .ad-q Quante green, .hq the --q-* tokens in Hrana values (hrana-app.css).
    <div className="ad hr qz-root" lang={locale}>
    <div className="ad-q hq qnt-public qp-dark qz qo">
      <LangMemo lang={locale} />
      <ParticleMode mode="app" />
      <HranaLight />

      <header className="qo-top">
        <button type="button" className="qo-x" onClick={() => void skip()} aria-label={signedIn ? c.skipDashboard : c.close} disabled={!!going}>
          <X aria-hidden="true" />
        </button>
        <ol className="qo-progress" aria-label={c.step(step + 1, STEPS.length)}>
          {STEPS.map((s, i) => (
            <li key={s} data-state={i < step ? 'done' : i === step ? 'now' : 'next'}><span /></li>
          ))}
        </ol>
        <Link href={signedIn ? '/dashboard' : quanteHref(locale === 'en' ? '/en' : '/quante')} className="qo-brand" aria-label="Quante">
          <QuanteBrand />
        </Link>
      </header>

      <main className="qo-main">
        {going ? (
          <div className="qo-step qo-going" role="status">
            <Loader2 className="qo-spin" aria-hidden="true" />
            <p>{signedIn ? c.takingYou(going) : c.creatingAccount}</p>
          </div>
        ) : (
          <div className="qo-step" key={step}>
            {step > 0 && (
              <button type="button" className="qo-back" onClick={() => setStep(step - 1)}>
                <ArrowLeft aria-hidden="true" />{c.back}
              </button>
            )}
            <h1 className="qo-h1" tabIndex={-1} ref={headRef}>{title}</h1>

            {step === 0 && (
              <div className="qo-cards">
                {PERSONAS.map((p) => {
                  const Icon = PERSONA_ICON[p.id]
                  return (
                    <button key={p.id} type="button" className="qo-card glass" aria-pressed={answers.persona === p.id} onClick={() => pickPersona(p.id)}>
                      <span className="qo-ic" data-tone={p.id}><Icon aria-hidden="true" /></span>
                      <span className="qo-tx"><b>{c.persona[p.id].label}</b><small>{c.persona[p.id].text}</small></span>
                      <ArrowRight className="qo-ar" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            )}

            {step === 1 && (
              <>
                <div className="qo-cards">
                  {goals.filter((g) => !('needsStore' in g)).map((g) => {
                    const Icon = GOAL_ICON[g.id]
                    return (
                      <button key={g.id} type="button" className="qo-card glass" aria-pressed={answers.goal === g.id} onClick={() => pickGoal(g.id)}>
                        <span className="qo-ic" data-tone={g.id}><Icon aria-hidden="true" /></span>
                        <span className="qo-tx"><b>{c.goal[g.id].label}</b><small>{c.goal[g.id].text}</small><small className="qo-free">{freeNote(g.id as FreeGoal, locale)}</small></span>
                        <span className="qo-mod">{g.module}</span>
                      </button>
                    )
                  })}
                </div>
                {goals.some((g) => 'needsStore' in g) && (
                  <>
                    <p className="qo-sec">{c.forStore}</p>
                    <div className="qo-cards qo-cards-sm">
                      {goals.filter((g) => 'needsStore' in g).map((g) => {
                        const Icon = GOAL_ICON[g.id]
                        return (
                          <button key={g.id} type="button" className="qo-card glass" aria-pressed={answers.goal === g.id} onClick={() => pickGoal(g.id)}>
                            <span className="qo-ic" data-tone={g.id}><Icon aria-hidden="true" /></span>
                            <span className="qo-tx"><b>{c.goal[g.id].label}</b><small>{c.goal[g.id].text}</small></span>
                            <span className="qo-mod">{g.module}</span>
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {step === 2 && (
              <form className="qo-form" onSubmit={submit}>
                {answers.goal === 'ads' && (
                  <>
                    <div className="qo-seg" role="radiogroup" aria-label={c.kindLabel}>
                      {kinds.map((k) => {
                        const Icon = KIND_ICON[k.id]
                        return (
                          <button key={k.id} type="button" role="radio" aria-checked={answers.adKind === k.id} className="qo-kind" onClick={() => set({ adKind: k.id })}>
                            <Icon aria-hidden="true" />
                            <b>{c.kind[k.id].label}</b>
                            <small>{c.kind[k.id].text}</small>
                          </button>
                        )
                      })}
                    </div>
                    {answers.adKind === 'plan' ? (
                      <StorePicker stores={stores} value={answers.projectId} onPick={(projectId) => set({ projectId })} label={c.planFor} empty={c.noStore} untitled={c.untitled} />
                    ) : (
                      <div className="qz-box glass qo-box">
                        <label className="qo-lab" htmlFor="qo-name">{c.product}</label>
                        <input id="qo-name" className="qo-in" value={answers.productName} maxLength={LIMITS.name} placeholder={ex.product}
                          autoComplete="off" onChange={(e) => set({ productName: e.currentTarget.value })} autoFocus />
                        <label className="qo-lab" htmlFor="qo-desc">{c.goodAt} <i>{c.optional}</i></label>
                        <textarea id="qo-desc" className="qo-in qo-ta" rows={3} value={answers.productDescription} maxLength={LIMITS.description}
                          placeholder={c.descPh} onChange={(e) => set({ productDescription: e.currentTarget.value })} />
                      </div>
                    )}
                  </>
                )}

                {answers.goal === 'scan' && (
                  <div className="qz-box glass qo-box">
                    <label className="qo-lab" htmlFor="qo-url">{c.storeAddress}</label>
                    <div className="qo-url">
                      <Globe aria-hidden="true" />
                      <input id="qo-url" className="qo-in" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false}
                        placeholder={c.urlPh} value={answers.url} maxLength={LIMITS.url} aria-invalid={urlBad || undefined}
                        onChange={(e) => set({ url: e.currentTarget.value })} onBlur={() => setUrlTouched(true)} autoFocus />
                    </div>
                    {urlBad && <p className="qo-err" role="alert">{c.urlBad}</p>}
                    <p className="qo-hint">{c.platforms}</p>
                  </div>
                )}

                {answers.goal === 'new' && (
                  <div className="qz-box glass qo-box">
                    <label className="qo-lab" htmlFor="qo-brief">{c.describe}</label>
                    <textarea id="qo-brief" className="qo-in qo-ta" rows={4} value={answers.storeBrief} maxLength={LIMITS.brief}
                      placeholder={ex.brief} onChange={(e) => set({ storeBrief: e.currentTarget.value })} autoFocus />
                    <div className="qo-chips">
                      <button type="button" className="qz-b" onClick={() => set({ storeBrief: ex.brief })}>{c.useExample}</button>
                    </div>
                  </div>
                )}

                {(answers.goal === 'edit' || answers.goal === 'review') && (
                  <StorePicker stores={stores} value={answers.projectId} onPick={(projectId) => set({ projectId })} label={c.yourStores} empty={c.noStore} untitled={c.untitled} />
                )}

                <div className="qo-go">
                  <button type="submit" className="qz-go" disabled={!ready}>
                    {signedIn ? ctaLabel(answers, c) : c.createAndGo}
                    <span className="ar"><ArrowRight aria-hidden="true" /></span>
                  </button>
                  <p className="qo-note">{nextNote(answers, signedIn, c)}</p>
                </div>
              </form>
            )}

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
  if (!stores.length) {
    return <p className="qo-note">{empty}</p>
  }
  return (
    <fieldset className="qo-stores">
      <legend className="qo-lab">{label}</legend>
      {stores.map((s) => (
        <label key={s.id} className="qo-store" data-on={value === s.id || undefined}>
          <input type="radio" name="qo-store" value={s.id} checked={value === s.id} onChange={() => onPick(s.id)} />
          <span className="qo-store-l" aria-hidden="true">{s.name.slice(0, 1).toUpperCase()}</span>
          <span className="qo-store-n">{s.name || untitled}</span>
          {value === s.id && <Check className="qo-store-c" aria-hidden="true" />}
        </label>
      ))}
    </fieldset>
  )
}
