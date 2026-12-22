'use client'

// /qads → Plan (lib/qads/plan): Qads reads one of your stores (brand kit + products) and what your
// competitors are running (Meta Ad Library), then writes who to target, what works for the
// competitors, a set of ad concepts and a posting calendar. Every ad concept is one click into the
// normal Ad or Character composer (prefilled, with the store's own product photo when it has one);
// nothing renders or spends until the owner presses Generate there. The calendar downloads as
// CSV or .ics.
// Redesigned 2026-12-06 (owner: „všechny panely… jak Character tak i Plan“ — a setting must show
// what it does): the form has a live "What you'll get" board next to it (customers, competitors,
// N ad frames, the N-day calendar on the picked channels), and the plan reads as a board: KPIs,
// people with faces, numbered findings, ads drawn in their real format, a cadence strip + the days.
// Styles: .qn-* in qads-panels.css, tokens only.

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import {
  ArrowRight, CalendarDays, Clapperboard, Download, ExternalLink, ImageIcon, Play, Radar, Sparkles, Store, UserRound, UsersRound, X,
} from 'lucide-react'
import { CREDIT_COSTS } from '@/lib/config'
import {
  MAX_COMPETITORS,
  PLAN_AD_COUNTS,
  PLAN_CHANNELS,
  PLAN_COUNTRIES,
  PLAN_DAYS,
  PLAN_LANGUAGES,
  hookTypeLabel,
  type Persona,
  type Plan,
  type PlanConcept,
  type PlanAd,
  type PlanChannel,
  type PlanFormat,
  type PlanInput,
} from '@/lib/qads/plan/model'
import type { CompetitorAd, ResearchResult } from '@/lib/qads/plan/ad-library'
import { calendarCsv, calendarIcs, postDate } from '@/lib/qads/plan/calendar'
import { describeTraits, type CharacterTraits } from '@/lib/qads/tiktoker'
import { Field, Seg } from './QadsKit'
import { PlanResults } from './QadsPlanResults'

export interface PlanStore { projectId: string; projectName: string }

export interface PlanRecord {
  id: string
  projectId: string
  status: 'running' | 'done' | 'failed'
  input: PlanInput
  research: ResearchResult | Record<string, never>
  plan: Plan | null
  error: string | null
  creditsCharged: number
  createdAt: string
}

const COST = CREDIT_COSTS.qads_plan
const KIND_LABEL: Record<PlanAd['kind'], string> = { video: 'Video', image: 'Photo', character: 'Creator' }
const KIND_ICON = { video: Play, image: ImageIcon, character: UserRound } as const
const CHANNEL_LABEL = Object.fromEntries(PLAN_CHANNELS.map((c) => [c.id, c.label])) as Record<PlanChannel, string>
const LANG_NAME: Record<PlanInput['language'], string> = { cs: 'Czech', en: 'English', sk: 'Slovak', de: 'German' }
const RESEARCH_TEXT: Record<ResearchResult['status'], string> = {
  ok: '',
  no_terms: 'No competitors were named, so the plan is built from your store alone.',
  not_configured: 'Competitor research isn’t connected yet, so the plan is built from your store alone.',
  nothing_found: 'No active ads were found for those competitors in this market.',
  error: 'Meta’s Ad Library couldn’t be reached, so the plan is built from your store alone.',
}
const WORKING = ['Reading your brand and products…', 'Looking at what competitors run…', 'Finding your key customers…', 'Writing the ads and the calendar…']
// The preview board's sketch of the ads: formats in turn, as a plan usually mixes them.
const SKETCH_FORMATS: PlanFormat[] = ['9:16', '4:5', '1:1', '9:16']

function tomorrow(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
}

function save(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function slug(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'store'
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase()
}

const ratio = (f: PlanFormat) => f.replace(':', ' / ')
// An ad concept's frame in its real shape (px at full size; phones scale it by --qn-fs).
const FRAME: Record<PlanFormat, [number, number]> = { '9:16': [66, 118], '4:5': [90, 112], '1:1': [100, 100] }

export function QadsPlan({
  signedIn,
  agency,
  stores,
  initialProjectId,
  onSignIn,
  onMakeAd,
  onMakeCharacter,
  onCharged,
}: {
  signedIn: boolean
  agency: boolean
  stores: PlanStore[]
  initialProjectId: string | null
  onSignIn: (returnTo: string) => void
  onMakeAd: (ad: PlanAd, projectId: string, language: PlanInput['language'], concept: PlanConcept | null) => void
  onMakeCharacter: (traits: CharacterTraits, ad: PlanAd | null, projectId: string, concept: PlanConcept | null) => void
  onCharged: (credits: number) => void
}) {
  const [picked, setProjectId] = useState<string | null>(initialProjectId)
  // A store from the link (?project=) or the one picked; with a single store, that one.
  const projectId = picked ?? (stores.length === 1 ? stores[0].projectId : null)
  const [termList, setTermList] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [country, setCountry] = useState<PlanInput['country']>('CZ')
  const [adCount, setAdCount] = useState<PlanInput['adCount']>(9)
  const [days, setDays] = useState<PlanInput['days']>(14)
  const [channels, setChannels] = useState<PlanChannel[]>(['tiktok', 'instagram'])
  const [language, setLanguage] = useState<PlanInput['language']>('cs')
  const [goal, setGoal] = useState('')
  const [plans, setPlans] = useState<PlanRecord[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [ready, setReady] = useState(true)
  const [researchReady, setResearchReady] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [phase, setPhase] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [nextError, setNextError] = useState<string | null>(null)
  const [start, setStart] = useState(tomorrow)

  const store = stores.find((s) => s.projectId === projectId) ?? null

  // The selected store's earlier plans; the newest finished one opens.
  useEffect(() => {
    if (!signedIn || !projectId) return
    let stop = false
    void fetch(`/api/qads/plan?projectId=${projectId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { plans?: PlanRecord[]; ready?: boolean; researchReady?: boolean } | null) => {
        if (stop || !d) return
        setPlans(d.plans ?? [])
        setReady(d.ready !== false)
        setResearchReady(d.researchReady !== false)
        setActiveId((d.plans ?? []).find((p) => p.status === 'done' && p.plan)?.id ?? null)
      })
      .catch(() => {})
    return () => { stop = true }
  }, [signedIn, projectId])

  useEffect(() => {
    if (!submitting) return
    const t = setInterval(() => setPhase((p) => Math.min(p + 1, WORKING.length - 1)), 7000)
    return () => clearInterval(t)
  }, [submitting])

  const active = plans.find((p) => p.id === activeId && p.plan) ?? null
  const finished = plans.filter((p) => p.status === 'done' && p.plan)
  // Typed names become chips at a comma or Enter; what is still being typed counts too.
  const terms = useMemo(
    () => [...new Set([...termList, draft].map((t) => t.trim()).filter((t) => t.length >= 2))].slice(0, MAX_COMPETITORS),
    [termList, draft],
  )
  const full = termList.length >= MAX_COMPETITORS

  const commit = (parts: string[]) =>
    setTermList((prev) => [...new Set([...prev, ...parts.map((p) => p.trim().slice(0, 60)).filter((p) => p.length >= 2)])].slice(0, MAX_COMPETITORS))
  const onDraft = (v: string) => {
    const parts = v.split(/[,\n]/)
    if (parts.length > 1) {
      commit(parts.slice(0, -1))
      setDraft(parts[parts.length - 1])
    } else setDraft(v)
  }
  const onTermKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && draft.trim()) { e.preventDefault(); commit([draft]); setDraft('') }
    else if (e.key === 'Backspace' && !draft && termList.length) setTermList((prev) => prev.slice(0, -1))
  }
  const removeTerm = (t: string) => setTermList((prev) => prev.filter((x) => x !== t))

  const toggleChannel = (c: PlanChannel) =>
    setChannels((prev) => (prev.includes(c) ? (prev.length > 1 ? prev.filter((x) => x !== c) : prev) : [...prev, c]))

  const write = async (next?: { rec: PlanRecord; explore: number; minVisits: number }) => {
    if (!signedIn) return onSignIn('/qads?mode=plan')
    if (!projectId) return setError('Pick a store first.')
    setError(null)
    setNextError(null)
    setPhase(0)
    setSubmitting(true)
    // The next round keeps the earlier plan's settings and adds its measured results.
    const body = next
      ? { ...next.rec.input, projectId: next.rec.projectId, previous: { planId: next.rec.id, explore: next.explore, minVisits: next.minVisits } }
      : { projectId, competitors: terms, country, adCount, days, channels, language, goal: goal.trim() }
    const fail = (m: string) => (next ? setNextError(m) : setError(m))
    try {
      const res = await fetch('/api/qads/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (d.setup) setReady(false)
        fail(String(d.error ?? 'Writing the plan failed. Try again.'))
        return
      }
      const rec = d.plan as PlanRecord
      setPlans((prev) => [rec, ...prev.filter((p) => p.id !== rec.id)])
      setActiveId(rec.id)
      if (d.charged) onCharged(Number(d.charged))
      requestAnimationFrame(() => document.getElementById('qp-out')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } catch {
      fail('Could not reach the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (signedIn && stores.length === 0) {
    return (
      <section className="qz-box glass qn" aria-label="Growth plan">
        <div className="qn-empty">
          <span className="qn-empty-ic" aria-hidden="true"><Store /></span>
          <p className="qn-empty-h">A plan starts from a store.</p>
          <p>Qads reads your products and brand to plan the ads. Build a store first, or bring your current one over with Qscan.</p>
          <div className="qn-empty-a">
            <Link className="qz-go" href="/new">Build a store <span className="ar" aria-hidden="true"><ArrowRight /></span></Link>
            <Link className="qz-b" href="/qscan">Import with Qscan</Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="qz-box glass qn" aria-label="Growth plan">
        <div className="qn-grid">
          <div className="qn-form">
            <p className="qn-lead"><Sparkles aria-hidden="true" />Who to target, what works for your competitors, the ads to make and when to post them.</p>

            {/* ── 1 · store ── */}
            <div className="qk-step">
              <h3 className="qk-step-h"><span>1</span>Your store</h3>
              {signedIn ? (
                <div className="qn-stores" role="radiogroup" aria-label="Store">
                  {stores.map((s) => (
                    <button key={s.projectId} type="button" role="radio" aria-checked={projectId === s.projectId} className="qn-store" onClick={() => setProjectId(s.projectId)}>
                      <span className="qn-mono" aria-hidden="true">{initials(s.projectName)}</span>
                      <b>{s.projectName}</b>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="qn-note">Sign in and pick one of your Quante stores — Qads reads its products and brand kit.</p>
              )}
            </div>

            {/* ── 2 · competitors ── */}
            <div className="qk-step">
              <h3 className="qk-step-h"><span>2</span>Competitors <small>optional</small></h3>
              <div className="qn-terms" onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
                {termList.map((t) => (
                  <span key={t} className="qn-term">
                    {t}
                    <button type="button" onClick={() => removeTerm(t)} aria-label={`Remove ${t}`}><X aria-hidden="true" /></button>
                  </span>
                ))}
                <label className="vh" htmlFor="qp-comp">Competitor brands or keywords — press Enter or a comma after each</label>
                <input
                  id="qp-comp"
                  maxLength={320}
                  value={draft}
                  disabled={full}
                  onChange={(e) => onDraft(e.target.value)}
                  onKeyDown={onTermKey}
                  onBlur={() => { if (draft.trim().length >= 2) { commit([draft]); setDraft('') } }}
                  placeholder={termList.length ? (full ? '' : 'Another one…') : 'Brands or keywords, e.g. Huel, greens powder'}
                />
              </div>
              <Field label="Market" hint="where their ads run">
                <Seg label="Market" size="sm" value={country} onChange={setCountry} options={PLAN_COUNTRIES.map((c) => ({ id: c, label: c }))} wide />
              </Field>
              <p className="qn-note">
                {researchReady
                  ? 'Qads reads their active ads in Meta’s public Ad Library and learns the hooks and formats that keep running. It adapts ideas — it never copies their ads.'
                  : 'Competitor research isn’t connected yet — the plan is built from your store alone.'}
              </p>
            </div>

            {/* ── 3 · the plan ── */}
            <div className="qk-step">
              <h3 className="qk-step-h"><span>3</span>The plan</h3>
              <div className="qn-two">
                <Field label="Ads">
                  <Seg label="Ads" value={adCount} onChange={setAdCount} options={PLAN_AD_COUNTS.map((n) => ({ id: n, label: String(n) }))} wide />
                </Field>
                <Field label="Days">
                  <Seg label="Calendar length" value={days} onChange={setDays} options={PLAN_DAYS.map((n) => ({ id: n, label: String(n) }))} wide />
                </Field>
              </div>
              <Field label="Post on" hint="one or more">
                <div className="qn-chs" role="group" aria-label="Channels">
                  {PLAN_CHANNELS.map((c) => (
                    <button key={c.id} type="button" className="qn-chip" data-ch={c.id} aria-pressed={channels.includes(c.id)} onClick={() => toggleChannel(c.id)}>
                      <i aria-hidden="true" />{c.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Language of the ads" hint={LANG_NAME[language]}>
                <Seg label="Language" value={language} onChange={setLanguage} options={PLAN_LANGUAGES.map((l) => ({ id: l, label: l.toUpperCase(), title: LANG_NAME[l] }))} wide />
              </Field>
              <label className="vh" htmlFor="qp-goal">Anything to focus on (optional)</label>
              <input id="qp-goal" className="qk-input" maxLength={300} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Anything to focus on? e.g. the new flavour, Christmas (optional)" />
            </div>
          </div>

          <PlanPreview store={store?.projectName ?? null} terms={terms} country={country} adCount={adCount} days={days} channels={channels} language={language} goal={goal.trim()} />
        </div>

        <div className="qk-foot">
          <div className="qk-foot-t">
            <p className="qn-sum" aria-live="polite">
              {submitting
                ? <><span className="qv-pulse" aria-hidden="true" />{WORKING[phase]}</>
                : store ? `${store.projectName} · ${adCount} ads · ${days} days` : signedIn ? 'Pick a store' : `${adCount} ads · ${days} days`}
            </p>
            <p className="qk-fine">The plan only suggests. Each ad opens in the Ad or Character composer, where you see the price before anything is made.</p>
          </div>
          <button type="button" className="qz-go" disabled={submitting || !ready || (signedIn && !projectId)} onClick={() => void write()}>
            {submitting ? 'Writing…' : 'Write the plan'}
            <span className="cr">{agency ? 'Included' : `${COST} cr`}</span>
            <span className="ar" aria-hidden="true"><ArrowRight /></span>
          </button>
        </div>
        {!ready && <p className="qz-err" role="alert">Qads Plan isn’t set up yet on this server.</p>}
        {error && <p className="qz-err" role="alert">{error}</p>}
      </section>

      {finished.length > 1 && (
        <div className="qn-history" role="radiogroup" aria-label="Earlier plans">
          <span>Earlier plans</span>
          {finished.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === activeId} onClick={() => setActiveId(p.id)}>
              {p.plan!.round && p.plan!.round > 1 ? `Round ${p.plan!.round} · ` : ''}{new Date(p.createdAt).toLocaleDateString()} · {p.plan!.ads.length} ads
            </button>
          ))}
        </div>
      )}

      {active && active.plan && (
        <PlanView
          rec={active}
          plan={active.plan}
          storeName={store?.projectName ?? ''}
          start={start}
          setStart={setStart}
          onMakeAd={(ad, index) => onMakeAd(ad, active.projectId, active.input.language, { planId: active.id, index })}
          onMakeCharacter={(traits, ad, index) => onMakeCharacter(traits, ad, active.projectId, ad && index !== null ? { planId: active.id, index } : null)}
          results={
            <PlanResults
              key={active.id}
              planId={active.id}
              plan={active.plan}
              adCount={active.input.adCount ?? active.plan.ads.length}
              agency={agency}
              writing={submitting}
              onWriteNext={(explore, minVisits) => void write({ rec: active, explore, minVisits })}
            />
          }
          nextError={nextError}
        />
      )}
    </>
  )
}

/** "What you'll get": the plan's parts drawn from the settings, so each control shows its effect. */
function PlanPreview({ store, terms, country, adCount, days, channels, language, goal }: {
  store: string | null
  terms: string[]
  country: PlanInput['country']
  adCount: number
  days: number
  channels: PlanChannel[]
  language: PlanInput['language']
  goal: string
}) {
  // A sketch of the rhythm: the channels take turns, one post a day; every third day also carries a
  // second channel when there are two or more. The real plan decides the days.
  const cells = Array.from({ length: days }, (_, d) => {
    const first = channels[d % channels.length]
    const second = channels.length > 1 && d % 3 === 1 ? channels[(d + 1) % channels.length] : null
    return second && second !== first ? [first, second] : [first]
  })
  return (
    <aside className="qn-prev" aria-label="What you’ll get">
      <div className="qn-prev-in">
      <p className="qn-prev-k">What you’ll get{store ? <> for <b>{store}</b></> : null}</p>

      <div className="qn-pv">
        <p className="qn-pv-h"><UsersRound aria-hidden="true" />Your key customers <small>3–4 people</small></p>
        <div className="qn-faces" aria-hidden="true">
          {[0, 1, 2].map((i) => <i key={i} className={`qn-av t${i}`}><UserRound /></i>)}
        </div>
        <p className="qn-pv-t">Who they are, what bothers them and the first line that stops their scroll.</p>
      </div>

      <div className="qn-pv">
        <p className="qn-pv-h"><Radar aria-hidden="true" />What competitors run <small>{country}</small></p>
        {terms.length ? (
          <div className="qn-pv-terms">{terms.map((t) => <span key={t}>{t}</span>)}</div>
        ) : (
          <p className="qn-pv-t">Name a competitor and Qads learns from the ads they keep running. Optional.</p>
        )}
      </div>

      <div className="qn-pv">
        <p className="qn-pv-h"><Clapperboard aria-hidden="true" />{adCount} ads to make <small>in {LANG_NAME[language]}</small></p>
        <div className="qn-sketch" aria-hidden="true">
          {Array.from({ length: adCount }, (_, i) => <i key={i} style={{ aspectRatio: ratio(SKETCH_FORMATS[i % SKETCH_FORMATS.length]) }} />)}
        </div>
        <p className="qn-pv-t">Video, photo and creator ads — each one opens ready in the composer.{goal ? <> Focus: <b>{goal}</b>.</> : null}</p>
      </div>

      <div className="qn-pv">
        <p className="qn-pv-h"><CalendarDays aria-hidden="true" />{days}-day calendar</p>
        <div className="qn-cal-sk" data-days={days} aria-hidden="true">
          {cells.map((chs, d) => (
            <span key={d}>{chs.map((c) => <i key={c} data-ch={c} />)}</span>
          ))}
        </div>
        <p className="qn-legend">{channels.map((c) => <span key={c} data-ch={c}><i aria-hidden="true" />{CHANNEL_LABEL[c]}</span>)}</p>
      </div>
      </div>
    </aside>
  )
}

function PlanView({
  rec,
  plan,
  storeName,
  start,
  setStart,
  onMakeAd,
  onMakeCharacter,
  results,
  nextError,
}: {
  rec: PlanRecord
  plan: Plan
  storeName: string
  start: string
  setStart: (s: string) => void
  onMakeAd: (ad: PlanAd, index: number) => void
  onMakeCharacter: (traits: CharacterTraits, ad: PlanAd | null, index: number | null) => void
  results: React.ReactNode
  nextError: string | null
}) {
  const research = ('status' in rec.research ? rec.research : { status: 'no_terms', ads: [] }) as ResearchResult
  const adById = new Map<string, CompetitorAd>(research.ads.map((a) => [a.id, a]))
  const personaById = new Map<string, Persona>(plan.personas.map((p) => [p.id, p]))
  const personaTone = new Map<string, number>(plan.personas.map((p, i) => [p.id, i % 4]))
  const byDay = new Map<number, typeof plan.calendar>()
  for (const p of plan.calendar) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p])
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(Date.parse(start))
  const file = `qads-plan-${slug(storeName)}`
  const lastDay = Math.max(rec.input.days ?? 0, ...plan.calendar.map((p) => p.day))
  const usedChannels = PLAN_CHANNELS.filter((c) => plan.calendar.some((p) => p.channel === c.id)).map((c) => c.id)
  const channels = rec.input.channels?.length ? rec.input.channels : usedChannels
  const dayLabel = (day: number, opts: Intl.DateTimeFormatOptions) =>
    validStart ? new Date(`${postDate(start, day)}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC', ...opts }) : null

  return (
    <section id="qp-out" className="qn-out" aria-label="Your plan">
      <header className="qn-head">
        <p className="qn-kicker">Plan{plan.round && plan.round > 1 ? ` · round ${plan.round}` : ''} · {storeName || 'your store'} · {new Date(rec.createdAt).toLocaleDateString()}</p>
        <p className="qn-summary">{plan.summary}</p>
        <ul className="qn-kpis" aria-label="In this plan">
          <li><b>{plan.ads.length}</b><span>ads</span></li>
          <li><b>{plan.personas.length}</b><span>{plan.personas.length === 1 ? 'customer' : 'customers'}</span></li>
          <li><b>{plan.calendar.length}</b><span>posts in {lastDay} days</span></li>
          <li><b>{channels.length}</b><span>{channels.map((c) => CHANNEL_LABEL[c]).join(' · ')}</span></li>
        </ul>
        {plan.voice.length > 0 && (
          <ul className="qn-tags" aria-label="Tone of voice">
            {plan.voice.map((v) => <li key={v}>{v}</li>)}
          </ul>
        )}
      </header>

      {results}
      {nextError && <p className="qz-err" role="alert">{nextError}</p>}

      <div className="qn-sec">
        <h2 className="qn-h">Your key customers <span>{plan.personas.length}</span></h2>
        <div className="qn-personas">
          {plan.personas.map((p) => (
            <article key={p.id} className="qn-card qn-persona">
              <div className="qn-persona-h">
                <span className={`qn-av lg t${personaTone.get(p.id) ?? 0}`} aria-hidden="true">{initials(p.name)}</span>
                <div>
                  <p className="qn-persona-n">{p.name}</p>
                  {p.age && <p className="qn-persona-a">{p.age}</p>}
                </div>
              </div>
              <p className="qn-persona-s">{p.summary}</p>
              <div className="qn-pw">
                {p.pains.length > 0 && <div><p className="qn-l">Bothers them</p><ul>{p.pains.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                {p.desires.length > 0 && <div><p className="qn-l">They want</p><ul>{p.desires.map((x) => <li key={x}>{x}</li>)}</ul></div>}
              </div>
              {p.hooks.length > 0 && (
                <div className="qn-hooks">
                  <p className="qn-l">Lines that stop them</p>
                  {p.hooks.map((x) => <q key={x}>{x}</q>)}
                </div>
              )}
              <button type="button" className="qn-creator" onClick={() => onMakeCharacter(p.traits, null, null)} title={describeTraits(p.traits)}>
                <UserRound aria-hidden="true" /> Create a creator for them <ArrowRight aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </div>

      <div className="qn-sec">
        <h2 className="qn-h">What works for your competitors {plan.insights.length > 0 && <span>{plan.insights.length}</span>}</h2>
        {plan.insights.length > 0 ? (
          <ol className="qn-insights">
            {plan.insights.map((i, k) => (
              <li key={i.title} className="qn-card">
                <span className="qn-num" aria-hidden="true">{String(k + 1).padStart(2, '0')}</span>
                <div>
                  <p className="qn-insight-t">{i.title}</p>
                  <p>{i.detail}</p>
                  {i.adIds.length > 0 && (
                    <p className="qn-src">
                      {i.adIds.map((id) => adById.get(id)).filter(Boolean).map((a) => (
                        <a key={a!.id} href={a!.libraryUrl} target="_blank" rel="noopener noreferrer">
                          {a!.pageName} · running {a!.daysRunning} days <ExternalLink aria-hidden="true" />
                        </a>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="qn-note">{RESEARCH_TEXT[research.status] || 'Nothing stood out in the competitors’ ads.'}</p>
        )}
      </div>

      <div className="qn-sec">
        <h2 className="qn-h">Ads to make <span>{plan.ads.length}</span></h2>
        <div className="qn-ads">
          {plan.ads.map((ad, i) => {
            const persona = personaById.get(ad.personaId)
            const src = ad.inspiredBy ? adById.get(ad.inspiredBy) : null
            const Icon = KIND_ICON[ad.kind]
            return (
              <article key={i} className="qn-card qn-ad">
                <div className="qn-ad-cover" data-kind={ad.kind} aria-hidden="true">
                  <span className="qn-ad-frame" style={{ width: `calc(${FRAME[ad.format][0]}px * var(--qn-fs, 1))`, height: `calc(${FRAME[ad.format][1]}px * var(--qn-fs, 1))` }}>
                    <Icon />
                    <small>{ad.format}</small>
                  </span>
                </div>
                <div className="qn-ad-body">
                  <p className="qn-ad-meta">
                    <b>{i + 1}</b>
                    <span className="qn-kind" data-kind={ad.kind}>{KIND_LABEL[ad.kind]}</span>
                    {persona && <span className={`qn-for t${personaTone.get(persona.id) ?? 0}`}><i aria-hidden="true" />{persona.name}</span>}
                  </p>
                  {(ad.hookType || (ad.origin && ad.origin !== 'new')) && (
                    <p className="qn-ad-why">
                      {ad.hookType && <span>{hookTypeLabel(ad.hookType)} hook</span>}
                      {ad.origin === 'winner' && <span data-o="winner">{ad.fromAd !== null && ad.fromAd !== undefined ? `Builds on ad ${ad.fromAd + 1} of round ${(plan.round ?? 2) - 1}` : 'Builds on a winner'}</span>}
                      {ad.origin === 'explore' && <span data-o="explore">New idea to test</span>}
                    </p>
                  )}
                  <p className="qn-ad-hook">{ad.hook}</p>
                  {ad.angle && <p className="qn-ad-angle">{ad.angle}</p>}
                  {ad.kind === 'character' && ad.script
                    ? <p className="qn-ad-copy">“{ad.script}”</p>
                    : ad.primaryText && <p className="qn-ad-copy">{ad.primaryText}</p>}
                  <p className="qn-ad-foot">
                    <span>{ad.product}</span>
                    {src && <a href={src.libraryUrl} target="_blank" rel="noopener noreferrer">Adapted from {src.pageName} <ExternalLink aria-hidden="true" /></a>}
                  </p>
                  <button
                    type="button"
                    className="qn-make"
                    onClick={() => (ad.kind === 'character' ? onMakeCharacter(persona?.traits ?? {}, ad, i) : onMakeAd(ad, i))}
                  >
                    {ad.kind === 'character' ? 'Make with a creator' : 'Make this ad'}
                    <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {plan.calendar.length > 0 && (
        <div className="qn-sec">
          <h2 className="qn-h">When to post <span>{plan.calendar.length}</span></h2>
          <div className="qn-cal-bar">
            <label htmlFor="qp-start"><CalendarDays aria-hidden="true" /> Day 1 is</label>
            <input id="qp-start" type="date" className="qk-input qn-date" value={start} onChange={(e) => setStart(e.target.value)} />
            <span className="qn-cal-gap" />
            <button type="button" className="qz-b" disabled={!validStart} onClick={() => save(`${file}.csv`, 'text/csv;charset=utf-8', calendarCsv(plan, start))}>
              <Download aria-hidden="true" /> CSV
            </button>
            <button type="button" className="qz-b" disabled={!validStart} onClick={() => save(`${file}.ics`, 'text/calendar;charset=utf-8', calendarIcs(plan, start, { planId: rec.id, storeName }))}>
              <Download aria-hidden="true" /> Calendar (.ics)
            </button>
          </div>

          <div className="qn-strip" role="img" aria-label={`${plan.calendar.length} posts over ${lastDay} days`}>
            <div className="qn-strip-in" style={{ gridTemplateColumns: `repeat(${lastDay}, minmax(0, 1fr))`, minWidth: lastDay * 30 }}>
              {Array.from({ length: lastDay }, (_, k) => {
                const day = k + 1
                const posts = byDay.get(day) ?? []
                return (
                  <span key={day} className={'qn-strip-d' + (posts.length ? ' on' : '')}>
                    <span className="qn-strip-dots">
                      {posts.map((p, n) => <i key={n} data-ch={p.channel} className={p.adIndex !== null ? 'ad' : ''} />)}
                    </span>
                    <small>{dayLabel(day, { day: 'numeric' }) ?? day}</small>
                  </span>
                )
              })}
            </div>
          </div>
          <p className="qn-legend">
            {usedChannels.map((c) => <span key={c} data-ch={c}><i aria-hidden="true" />{CHANNEL_LABEL[c]}</span>)}
            <span className="qn-legend-k"><i className="ad" aria-hidden="true" />publishes an ad</span>
            <span className="qn-legend-k"><i className="idea" aria-hidden="true" />post idea</span>
          </p>

          <ol className="qn-days">
            {[...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, posts]) => (
              <li key={day}>
                <p className="qn-day"><b>Day {day}</b>{validStart && <span>{dayLabel(day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>}</p>
                <ul>
                  {posts.map((p, k) => (
                    <li key={k} className="qn-post">
                      <span className="qn-ch" data-ch={p.channel}><i aria-hidden="true" />{CHANNEL_LABEL[p.channel]}</span>
                      <span className="qn-post-t">
                        {p.adIndex !== null ? <b>Ad {p.adIndex + 1} · </b> : null}{p.idea}
                        {p.caption && <small>{p.caption}{p.hashtags.length ? ` ${p.hashtags.map((h) => `#${h}`).join(' ')}` : ''}</small>}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="qn-note">Post from your own accounts. AI creators are AI — label those videos as AI-generated content (TikTok and Meta require it).</p>
        </div>
      )}
    </section>
  )
}
