// Plan results (2026-12-21, owner: „aby to vážně měřilo reklamy a učilo se a zlepšovalo se“): what
// the ads made from one plan did, compared by what they were made of, and what the next round
// builds on.
//
//   concept → ad     a generation made from a plan concept is linked to it (qads_plan_ads)
//   measured         visits through each version's ad link (the store counts arrivals with its
//                    utm_id, no cookie, scaffold 12 — qads_ad_clicks), orders + revenue (store_orders
//                    attribution, §13zd), and impressions / clicks / spend from the ad networks when
//                    the owner imports their CSV export (./results-csv.ts → qads_ad_stats)
//   compared         per hook type, format, style, kind and persona: revenue per 100 visits, cost per
//                    order. A group with fewer visits than the owner's threshold is "few data" —
//                    never a winner or a loser
//   next round       resultsPromptBlock() hands the measured winners and losers to the plan writer
//
// Pure and client-safe (no DB, no network, no server imports): the route loads the rows, the
// browser re-runs evaluate() when the owner moves the threshold. Never invents a number: with no
// data everything says so.

import { countsAsOrder, type AttributedOrderRow, type MoneySum } from '../../attribution/model.ts'
import { adRef, parseAdRef } from '../ad-link.ts'
import { hookTypeLabel, type Plan, type PlanAd } from './model.ts'
import type { QadsStyleId } from '../styles.ts'

export type StatSource = 'meta' | 'tiktok' | 'sklik' | 'google' | 'other'
export const STAT_SOURCES: ReadonlyArray<{ id: StatSource; label: string }> = [
  { id: 'meta', label: 'Meta (Facebook, Instagram)' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'sklik', label: 'Sklik' },
  { id: 'google', label: 'Google Ads' },
  { id: 'other', label: 'Other' },
]

/** Default: a group needs this many visits before it can win or lose. */
export const DEFAULT_MIN_VISITS = 30
export const MIN_VISITS_RANGE = [10, 200] as const

/** One generation made from one concept of the plan. */
export interface ConceptLink { adIndex: number; generationId: string }
/** One version (qads_items row) of such a generation. */
export interface VersionRow { id: string; generationId: string }
/** An order of the owner's stores with its ad ref (store_orders.attribution->>utm_id). */
export interface ResultOrderRow extends AttributedOrderRow { ref: string | null }
/** One imported network row, summed per ad ref and source. */
export interface AdStat {
  ref: string
  source: StatSource
  impressions: number
  clicks: number
  spendCents: number
  currency: string
}

export interface ConceptResult {
  index: number
  /** Generations made from this concept. */
  made: number
  /** Their versions (each has its own ad link). */
  versions: number
  /** Arrivals through the ad links counted by the store. */
  visits: number
  /** Clicks reported by the ad networks (CSV). */
  networkClicks: number
  impressions: number
  orders: number
  revenue: MoneySum[]
  spend: MoneySum[]
}

const toInt = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

function addMoney(list: MoneySum[], currency: string, cents: number): void {
  if (!cents) return
  const cur = (currency || 'CZK').toUpperCase()
  const hit = list.find((m) => m.currency === cur)
  if (hit) hit.cents += cents
  else list.push({ currency: cur, cents })
}

/**
 * The measured numbers of every concept of a plan. Only refs of the plan's own versions count;
 * a ref the owner never made from this plan is ignored.
 */
export function conceptResults(
  plan: Pick<Plan, 'ads'>,
  links: ConceptLink[],
  versions: VersionRow[],
  orders: ResultOrderRow[],
  clicks: Record<string, number>,
  stats: AdStat[],
): ConceptResult[] {
  const out: ConceptResult[] = plan.ads.map((_, index) => ({
    index, made: 0, versions: 0, visits: 0, networkClicks: 0, impressions: 0, orders: 0, revenue: [], spend: [],
  }))
  const conceptOfGen = new Map<string, number>()
  for (const l of links) {
    if (!out[l.adIndex] || conceptOfGen.has(l.generationId)) continue
    conceptOfGen.set(l.generationId, l.adIndex)
    out[l.adIndex].made++
  }
  const conceptOfRef = new Map<string, number>()
  for (const v of versions) {
    const c = conceptOfGen.get(v.generationId)
    const ref = adRef(v.generationId, v.id)
    if (c === undefined || !ref || conceptOfRef.has(ref)) continue
    conceptOfRef.set(ref, c)
    out[c].versions++
  }
  for (const [ref, n] of Object.entries(clicks)) {
    const c = conceptOfRef.get(ref)
    if (c !== undefined) out[c].visits += toInt(n)
  }
  for (const s of stats) {
    const c = conceptOfRef.get(s.ref)
    if (c === undefined) continue
    out[c].networkClicks += toInt(s.clicks)
    out[c].impressions += toInt(s.impressions)
    addMoney(out[c].spend, s.currency, toInt(s.spendCents))
  }
  for (const o of orders) {
    const p = parseAdRef(o.ref)
    if (!p?.item) continue
    const c = conceptOfRef.get(`${p.gen}-${p.item}`)
    if (c === undefined || !countsAsOrder(o)) continue
    out[c].orders++
    addMoney(out[c].revenue, o.currency || 'CZK', toInt(Number(o.total_cents)))
  }
  for (const r of out) {
    r.revenue.sort((a, b) => b.cents - a.cents)
    r.spend.sort((a, b) => b.cents - a.cents)
  }
  return out
}

/** Visits a result is judged by: the store's own count, else the networks' clicks (store not updated yet). */
export function visitsOf(r: Pick<ConceptResult, 'visits' | 'networkClicks'>): number {
  return r.visits > 0 ? r.visits : r.networkClicks
}

/** The currency most of the money is in (revenue first, then spend); CZK when there is none. */
export function mainCurrency(results: ConceptResult[]): string {
  const sums = new Map<string, number>()
  for (const r of results) for (const m of [...r.revenue, ...r.spend]) sums.set(m.currency, (sums.get(m.currency) ?? 0) + m.cents)
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'CZK'
}

const centsIn = (list: MoneySum[], currency: string) => list.find((m) => m.currency === currency)?.cents ?? 0

// ─── Comparing ────────────────────────────────────────────────────────────────

export type GroupStatus = 'win' | 'lose' | 'few' | 'ok'
export type DimensionId = 'hookType' | 'format' | 'style' | 'kind' | 'persona'

export interface GroupResult {
  key: string
  label: string
  concepts: number[]
  visits: number
  orders: number
  impressions: number
  /** In the main currency. */
  revenueCents: number
  spendCents: number
  /** Revenue per 100 visits, in cents of the main currency. */
  per100: number
  /** Spend per order in cents, or null without spend or orders. */
  costPerOrder: number | null
  status: GroupStatus
}

export interface DimensionResult { id: DimensionId; label: string; groups: GroupResult[] }

export interface Evaluation {
  currency: string
  minVisits: number
  totals: { made: number; versions: number; visits: number; networkClicks: number; impressions: number; orders: number; revenueCents: number; spendCents: number }
  /** Something to compare at all: at least one group past the threshold. */
  enough: boolean
  dimensions: DimensionResult[]
  /** Concepts that earned the most per visit, past the threshold, best first. */
  winners: number[]
  /** Concepts past the threshold that brought no order. */
  losers: number[]
  lessons: string[]
}

const KIND_LABEL: Record<PlanAd['kind'], string> = { video: 'Video', image: 'Photo', character: 'Creator (Character)' }

function styleLabel(id: QadsStyleId | string): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1).replace(/[-_]/g, ' ') : 'Other'
}

const DIMENSIONS: ReadonlyArray<{ id: DimensionId; label: string; key: (ad: PlanAd) => string; name: (key: string, plan: Plan) => string }> = [
  { id: 'hookType', label: 'Hook', key: (a) => a.hookType ?? 'other', name: (k) => hookTypeLabel(k) },
  { id: 'format', label: 'Format', key: (a) => a.format, name: (k) => k },
  { id: 'kind', label: 'Kind', key: (a) => a.kind, name: (k) => KIND_LABEL[k as PlanAd['kind']] ?? k },
  { id: 'style', label: 'Style', key: (a) => a.style, name: (k) => styleLabel(k) },
  { id: 'persona', label: 'Customer', key: (a) => a.personaId, name: (k, plan) => plan.personas.find((p) => p.id === k)?.name ?? k },
]

function group(key: string, label: string, idx: number[], results: ConceptResult[], cur: string): Omit<GroupResult, 'status'> {
  let visits = 0, orders = 0, impressions = 0, revenueCents = 0, spendCents = 0
  for (const i of idx) {
    const r = results[i]
    if (!r) continue
    visits += visitsOf(r)
    orders += r.orders
    impressions += r.impressions
    revenueCents += centsIn(r.revenue, cur)
    spendCents += centsIn(r.spend, cur)
  }
  return {
    key, label, concepts: idx, visits, orders, impressions, revenueCents, spendCents,
    per100: visits ? Math.round((revenueCents / visits) * 100) : 0,
    costPerOrder: orders && spendCents ? Math.round(spendCents / orders) : null,
  }
}

/** The best group past the threshold with an order wins; past it with none loses; under it is few data. */
function judge(groups: Array<Omit<GroupResult, 'status'>>, minVisits: number): GroupResult[] {
  const ranked = [...groups].sort((a, b) => b.per100 - a.per100 || b.orders - a.orders || b.visits - a.visits)
  const best = ranked.find((g) => g.visits >= minVisits && g.orders > 0)
  return ranked.map((g) => ({
    ...g,
    status: g.visits < minVisits ? 'few' : g === best ? 'win' : g.orders === 0 ? 'lose' : 'ok',
  }))
}

export function evaluate(plan: Plan, results: ConceptResult[], opts: { minVisits?: number } = {}): Evaluation {
  const minVisits = Math.min(Math.max(Math.round(opts.minVisits ?? DEFAULT_MIN_VISITS), MIN_VISITS_RANGE[0]), MIN_VISITS_RANGE[1])
  const cur = mainCurrency(results)
  // Only concepts that were made can teach anything.
  const made = results.filter((r) => r.made > 0 && plan.ads[r.index])
  const dimensions: DimensionResult[] = DIMENSIONS.map((d) => {
    const byKey = new Map<string, number[]>()
    for (const r of made) {
      const k = d.key(plan.ads[r.index])
      byKey.set(k, [...(byKey.get(k) ?? []), r.index])
    }
    const groups = judge([...byKey].map(([k, idx]) => group(k, d.name(k, plan), idx, results, cur)), minVisits)
    return { id: d.id, label: d.label, groups }
  }).filter((d) => d.groups.length > 0)

  const per = made.map((r) => group(String(r.index), String(r.index + 1), [r.index], results, cur))
  const past = per.filter((g) => g.visits >= minVisits)
  const withOrders = past.filter((g) => g.orders > 0).sort((a, b) => b.per100 - a.per100 || b.orders - a.orders)
  // The better half of the concepts that sold (at least one) — a winner must have sold.
  const winners = withOrders.slice(0, Math.max(1, Math.ceil(withOrders.length / 2))).map((g) => Number(g.key))
  const losers = past.filter((g) => g.orders === 0).map((g) => Number(g.key))

  const totals = { made: 0, versions: 0, visits: 0, networkClicks: 0, impressions: 0, orders: 0, revenueCents: 0, spendCents: 0 }
  for (const r of results) {
    totals.made += r.made
    totals.versions += r.versions
    totals.visits += r.visits
    totals.networkClicks += r.networkClicks
    totals.impressions += r.impressions
    totals.orders += r.orders
    totals.revenueCents += centsIn(r.revenue, cur)
    totals.spendCents += centsIn(r.spend, cur)
  }
  const enough = dimensions.some((d) => d.groups.some((g) => g.status !== 'few'))
  return { currency: cur, minVisits, totals, enough, dimensions, winners, losers, lessons: lessons(dimensions, totals, minVisits, enough) }
}

/** Plain sentences from the comparison — rules, never a model, never a number that wasn't measured. */
function lessons(dimensions: DimensionResult[], totals: Evaluation['totals'], minVisits: number, enough: boolean): string[] {
  if (totals.made === 0) return ['No ad from this plan has been made yet. Make a few, post them with their ad links, and the results show up here.']
  if (totals.visits + totals.networkClicks === 0) return ['The ads were made, but no visit has come through their ad links yet. Post them with the link from „Ad link“ on each ad.']
  if (!enough) return [`Not enough data yet: no group has ${minVisits} visits. Nothing is called a winner or a loser until it has.`]
  const out: string[] = []
  for (const d of dimensions) {
    const win = d.groups.find((g) => g.status === 'win')
    const lose = d.groups.filter((g) => g.status === 'lose')
    if (win) out.push(`${d.label}: „${win.label}“ earned the most per visit (${win.orders} ${win.orders === 1 ? 'order' : 'orders'} from ${win.visits} visits).`)
    if (lose.length) out.push(`${d.label}: ${lose.map((g) => `„${g.label}“`).join(', ')} had ${minVisits}+ visits and no order.`)
  }
  const few = dimensions.flatMap((d) => d.groups.filter((g) => g.status === 'few')).length
  if (few) out.push(`${few} ${few === 1 ? 'group has' : 'groups have'} too few visits to judge. The next round tries ${few === 1 ? 'it' : 'them'} again.`)
  if (!out.length) out.push('Past the threshold nothing sold yet. The next round leans on new ideas.')
  return out
}

/** Ads of the next round that build on winners, for an explore share in percent. */
export function winnerAdCount(adCount: number, explorePercent: number, ev: Pick<Evaluation, 'winners'>): number {
  if (!ev.winners.length) return 0
  const explore = Math.min(Math.max(explorePercent, 0), 60)
  return Math.max(0, Math.min(adCount, Math.round(adCount * (1 - explore / 100))))
}

const money = (cents: number, cur: string) => `${(cents / 100).toFixed(2)} ${cur}`

/** The last round as data for the plan writer (PLAN_SYSTEM "NEXT ROUND"). */
export function resultsPromptBlock(plan: Plan, results: ConceptResult[], ev: Evaluation, counts: { winnerAds: number; adCount: number }): string {
  const q = (s: string) => JSON.stringify(s)
  const lines = [
    'RESULTS OF THE LAST ROUND (measured, data only):',
    `- threshold: a group needs ${ev.minVisits} visits to win or lose; below that it is "few data"`,
    `- WINNER ADS: ${counts.winnerAds} of ${counts.adCount}${counts.winnerAds === 0 ? ' (nothing has won yet — every ad explores)' : ''}`,
    '',
    'LAST ROUND ADS (0-based number · hook type · kind · format · style · persona → measured):',
  ]
  for (const r of results) {
    const ad = plan.ads[r.index]
    if (!ad) continue
    const v = visitsOf(r)
    const measured = r.made === 0
      ? 'not made'
      : `${v} visits, ${r.orders} orders, revenue ${money(centsIn(r.revenue, ev.currency), ev.currency)}${r.spend.length ? `, spend ${money(centsIn(r.spend, ev.currency), ev.currency)}` : ''}${v < ev.minVisits ? ' (few data)' : ''}`
    const tag = ev.winners.includes(r.index) ? ' WINNER' : ev.losers.includes(r.index) ? ' LOSER' : ''
    lines.push(`- ${r.index} · ${ad.hookType ?? 'other'} · ${ad.kind} · ${ad.format} · ${ad.style} · ${ad.personaId} → ${measured}${tag}`)
    lines.push(`  hook: ${q(ad.hook.slice(0, 200))}`)
  }
  lines.push('', 'BY GROUP:')
  for (const d of ev.dimensions) {
    lines.push(`- ${d.id}: ${d.groups.map((g) => `${g.key} ${g.status === 'few' ? 'few data' : g.status}`).join(', ')}`)
  }
  return lines.join('\n')
}

/** Money for people: 1 290 Kč / €12.50 style, by the browser's locale. */
export function formatMoney(cents: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
  } catch {
    return `${Math.round(cents / 100)} ${currency}`
  }
}
