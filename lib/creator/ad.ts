// Content Creator ↔ Ads — pure rules (browser + server): the ad copy a finished piece carries into
// Ads, and what its ad links brought back. A piece used as an ad is an ordinary ad there (a
// qads_generations row of style CREATOR_AD_STYLE), so its link, visits, orders and Plan work like
// every other ad's (lib/qads/ad-link.ts, lib/qads/plan/results.ts). Nothing here is estimated: numbers
// are the store's own visits and orders, and under MIN_VISITS nothing is called better or worse.
// Tested in __tests__/creator-ads.test.mjs.
import { tallyOrders, type MoneySum } from '../attribution/model.ts'
import { parseAdRef, shortId, type AdOrderRow, type AdVersion } from '../qads/ad-link.ts'
import { TEXT_MAX, TEXT_ROLES, type TextRole } from './kit.ts'
import type { OverlayText } from './kit-text.ts'

/** Under this many visits the numbers say nothing yet (the same threshold as Ads → Plan). */
export const MIN_VISITS = 30
/** Orders the best Brand kit must have: one lucky order is not a winner. */
export const MIN_ORDERS = 3

/** What marks a render of Ads as "this Creator piece" (qads_items.prompt_used). */
export const pieceMark = (jobId: string) => `creator:${jobId}`
export const jobOfMark = (v: unknown): string | null => (typeof v === 'string' ? /^creator:([0-9a-f-]{36})$/.exec(v)?.[1] ?? null : null)

// ─── The words an ad needs next to its picture ───────────────────────────────────────

const CTA: Record<string, string> = { cs: 'Nakoupit', en: 'Shop now', sk: 'Kúpiť', de: 'Jetzt kaufen' }
const cut = (v: string, max: number) => {
  const s = v.replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  const at = s.lastIndexOf(' ', max)
  return s.slice(0, at > max * 0.5 ? at : max).trim()
}
const firstSentence = (v: string) => /^.{3,}?[.!?…](?=\s|$)/.exec(v.replace(/\s+/g, ' ').trim())?.[0] ?? v

export interface AdWords { hook: string; primary_text: string; headline: string; cta: string }

/** The copy of one picture, from words the piece already has: nothing new is written. */
export function adWords(p: { texts: OverlayText[]; caption: string; hashtags: string[]; productName: string; language: string; slide?: number }): AdWords {
  const mine = p.texts.filter((t) => (p.slide ? t.slide === p.slide : true) && t.text.trim())
  const of = (role: OverlayText['role']) => mine.find((t) => t.role === role)?.text ?? p.texts.find((t) => t.role === role && t.text.trim())?.text ?? ''
  const head = of('headline')
  return {
    hook: cut(head || firstSentence(p.caption) || p.productName, 200),
    primary_text: [p.caption.trim(), p.hashtags.join(' ')].filter(Boolean).join('\n\n').slice(0, 2400) || p.productName,
    headline: cut(head || p.productName, 90),
    cta: cut(of('cta') || CTA[p.language] || CTA.en, 40),
  }
}

// ─── What the ad links brought ───────────────────────────────────────────────────────

export interface AdNumbers {
  /** Visits the store counted; the networks' own clicks (an imported report) when it counted none. */
  visits: number
  orders: number
  paid: number
  revenue: MoneySum[]
}
export const NO_NUMBERS: AdNumbers = { visits: 0, orders: 0, paid: 0, revenue: [] }

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)

interface Clicks { ref: string; clicks: number }
export interface Measured { orders: AdOrderRow[]; clicks: Clicks[]; stats: Clicks[] }

function tally(keys: string[], of: (ref: { gen: string; item: string | null }) => string | undefined, m: Measured): Map<string, AdNumbers> {
  const at = (ref: unknown) => { const r = parseAdRef(ref); return r ? of(r) : undefined }
  const store = new Map<string, number>()
  const net = new Map<string, number>()
  for (const [list, sum] of [[m.clicks, store], [m.stats, net]] as const) for (const c of list) { const k = at(c.ref); if (k) sum.set(k, (sum.get(k) ?? 0) + n(Number(c.clicks))) }
  const rows = new Map<string, AdOrderRow[]>()
  for (const o of m.orders) { const k = at(o.ref); if (k) rows.set(k, [...(rows.get(k) ?? []), o]) }
  return new Map(keys.map((k) => [k, { visits: store.get(k) || net.get(k) || 0, ...tallyOrders(rows.get(k) ?? []) }]))
}

/** Per generation (its 8-character id): every version of the ad counts, also one edited in Ads. */
export function numbersByAd(generationIds: string[], m: Measured): Map<string, AdNumbers> {
  const full = new Map(generationIds.map((id) => [shortId(id) ?? '', id]))
  return tally(generationIds, (r) => full.get(r.gen), m)
}
/** Per version of an ad, by its id. */
export function numbersByVersion(versions: { id: string; generationId: string }[], m: Measured): Map<string, AdNumbers> {
  const full = new Map(versions.map((v) => [`${shortId(v.generationId)}-${shortId(v.id)}`, v.id]))
  return tally(versions.map((v) => v.id), (r) => full.get(`${r.gen}-${r.item}`), m)
}

export function addNumbers(list: AdNumbers[]): AdNumbers {
  const revenue: MoneySum[] = []
  for (const m of list.flatMap((x) => x.revenue)) {
    const hit = revenue.find((r) => r.currency === m.currency)
    if (hit) hit.cents += m.cents
    else revenue.push({ ...m })
  }
  const sum = (k: 'visits' | 'orders' | 'paid') => list.reduce((a, x) => a + x[k], 0)
  return { visits: sum('visits'), orders: sum('orders'), paid: sum('paid'), revenue: revenue.sort((a, b) => b.cents - a.cents) }
}

/** few = too little to say anything · best = the one that sells best · ok = enough visits, no verdict. */
export type KitVerdict = 'few' | 'ok' | 'best'
export interface KitResult { key: string; ads: number; numbers: AdNumbers; verdict: KitVerdict }

const rate = (x: AdNumbers) => x.orders / Math.max(1, x.visits)

/**
 * Brand kits side by side. The best one needs somebody to beat: at least two kits past MIN_VISITS,
 * MIN_ORDERS of its own, and a better share of visits that ended in an order than any other.
 */
export function kitResults(pieces: { kit: string; numbers: AdNumbers }[]): KitResult[] {
  const by = new Map<string, AdNumbers[]>()
  for (const p of pieces) by.set(p.kit, [...(by.get(p.kit) ?? []), p.numbers])
  const all = [...by].map(([key, list]) => ({ key, ads: list.length, numbers: addNumbers(list) }))
  const past = all.filter((k) => k.numbers.visits >= MIN_VISITS).sort((a, b) => rate(b.numbers) - rate(a.numbers))
  const best = past.length > 1 && past[0].numbers.orders >= MIN_ORDERS && rate(past[0].numbers) > rate(past[1].numbers) ? past[0].key : null
  return all.map((k) => ({ ...k, verdict: k.key === best ? 'best' : k.numbers.visits < MIN_VISITS ? 'few' : 'ok' }))
}

// ─── The Brand kit over an ad made in Ads ────────────────────────────────────────────

/** Formats of Ads a Brand kit is laid out for. */
export const KIT_AD_FORMATS = { '9:16': 'reel', '4:5': 'post' } as const
export type KitAdFormat = keyof typeof KIT_AD_FORMATS
export const kitAdFormat = (f: string): KitAdFormat | null => (f in KIT_AD_FORMATS ? (f as KitAdFormat) : null)

export type DressWords = Partial<Record<TextRole, string>>
/** The ad's own copy as the words on the picture: the hook is the headline there. */
export const wordsOfCopy = (c?: { hook: string; headline: string; cta: string } | null): DressWords => (c ? { headline: cut(c.hook, TEXT_MAX.headline), sub: cut(c.headline, TEXT_MAX.sub), cta: cut(c.cta, TEXT_MAX.cta) } : {})
/** When each of them is on a clip this long: the headline first, the call to action at the end. */
export function dressTexts(words: DressWords, seconds: number): { role: TextRole; text: string; start: number; end: number; slide: number }[] {
  const from: Record<TextRole, number> = { headline: 0.3, sub: 0.8, badge: 0.5, cta: Math.max(0.5, seconds - 3) }
  return TEXT_ROLES.flatMap((role) => (words[role]?.trim() ? [{ role, text: words[role] as string, start: seconds ? from[role] : 0, end: seconds, slide: 1 }] : []))
}

/** What marks a version of an ad dressed in a Brand kit (qads_items.prompt_used). */
export const dressMark = (kit: string, name: string, from: string) => JSON.stringify({ kit, name, from })
export function kitOfMark(v: unknown): string | null {
  if (typeof v !== 'string' || !v.startsWith('{"kit"')) return null
  try { const k = (JSON.parse(v) as { kit?: unknown }).kit; return typeof k === 'string' && k ? k : null } catch { return null }
}

// ─── What the browser gets ───────────────────────────────────────────────────────────

export interface PieceAd {
  generationId: string; projectId: string | null; productName: string; createdAt: string
  versions: AdVersion[]
  /** Signed links to the copies kept for Ads. */
  media: string[]
  cover: string | null
}
/** GET /api/creator/jobs/[id]/ad. `ready: false` = the store does not count orders by ad yet. */
export interface PieceAdView { ad: PieceAd | null; numbers: AdNumbers; ready: boolean }
/** GET /api/creator/results. A piece is named by the root of its versions. */
export interface CreatorResults { ready: boolean; pieces: { rootId: string; jobId: string; numbers: AdNumbers }[]; kits: KitResult[] }
