// „Kdy se vyplatí Agency“ (owner 2026-12-14): a month of work priced two ways — credits (the
// cheapest mix of packs) + hosting per store, against the Agency plan (monthly, or yearly / 12) —
// and the break-even point. Every number comes from the code that charges: CREDIT_COSTS,
// computeGeneratorCost (via lib/quante-calc.ts), the credit packs, HOSTING_MONTHLY_USD,
// AGENCY_MONTHLY_USD / AGENCY_ANNUAL_USD and the Agency fair-use caps. Pure: no clock, no I/O.
// Tested in __tests__/agency-calc.test.mjs.
import { AGENCY_ANNUAL_USD, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_MONTHLY_USD, PRO_PLAN } from './config.ts'
import { CREDIT_PACKS, packStandardCredits, type CreditPack } from './credit-packs.ts'
import { photoCredits, videoCredits, CALC_SECONDS, type VideoQuality } from './quante-calc.ts'

export interface MonthInput {
  /** new stores generated a month (Generate, or a store built from a Qscan scan — same price) */
  stores: number
  /** chat edits a month */
  edits: number
  /** ad photos a month */
  photos: number
  /** ad videos a month, each its own Qads generation */
  videos: number
  videoSeconds: number
  videoQuality: VideoQuality
  /** reviews by the 20 Qgent agents a month */
  reviews: number
  /** stores on Quante hosting */
  hosted: number
}

export const MONTH_LIMITS = { stores: 200, edits: 3000, photos: 2000, videos: 500, reviews: 300, hosted: 300 } as const

const clamp = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)))

export function cleanMonth(i: Partial<MonthInput>): MonthInput {
  return {
    stores: clamp(i.stores, MONTH_LIMITS.stores),
    edits: clamp(i.edits, MONTH_LIMITS.edits),
    photos: clamp(i.photos, MONTH_LIMITS.photos),
    videos: clamp(i.videos, MONTH_LIMITS.videos),
    videoSeconds: (CALC_SECONDS as readonly number[]).includes(Number(i.videoSeconds)) ? Number(i.videoSeconds) : 5,
    videoQuality: i.videoQuality === 'preview' ? 'preview' : 'final',
    reviews: clamp(i.reviews, MONTH_LIMITS.reviews),
    hosted: clamp(i.hosted, MONTH_LIMITS.hosted),
  }
}

export interface PackMix {
  /** count per pack id, only packs actually bought */
  items: { id: string; label: string; count: number }[]
  credits: number
  priceCents: number
}

/** The cheapest mix of packs that gives at least `need` credits (standard credits: base + permanent
 *  bonus — a month-by-month plan must not lean on a time-limited offer). Exact over every count of
 *  every pack but the biggest one, which fills the rest; ties go to fewer packs. */
export function cheapestMix(need: number, packs: CreditPack[] = CREDIT_PACKS): PackMix {
  const n = Math.max(0, Math.ceil(need))
  if (n === 0 || !packs.length) return { items: [], credits: 0, priceCents: 0 }
  const sorted = [...packs].sort((a, b) => packStandardCredits(b) - packStandardCredits(a))
  const big = sorted[0]
  const rest = sorted.slice(1)
  const bigC = packStandardCredits(big)
  let best: { counts: number[]; credits: number; price: number; packs: number } | null = null
  // Every combination of the smaller packs that stays below one big pack's worth beyond the need
  // (more of them never beats a big pack: the ladder is cheaper per credit as it grows).
  const caps = rest.map((p) => Math.ceil(bigC / packStandardCredits(p)) + 1)
  const counts = rest.map(() => 0)
  for (;;) {
    const smallC = counts.reduce((s, c, k) => s + c * packStandardCredits(rest[k]), 0)
    const smallP = counts.reduce((s, c, k) => s + c * rest[k].priceCents, 0)
    const bigN = Math.max(0, Math.ceil((n - smallC) / bigC))
    const credits = smallC + bigN * bigC
    const price = smallP + bigN * big.priceCents
    const total = bigN + counts.reduce((s, c) => s + c, 0)
    if (credits >= n && (!best || price < best.price || (price === best.price && total < best.packs))) {
      best = { counts: [bigN, ...counts], credits, price, packs: total }
    }
    let k = 0
    while (k < counts.length && counts[k] === caps[k]) counts[k++] = 0
    if (k === counts.length) break
    counts[k]++
  }
  const all = [big, ...rest]
  return {
    items: best!.counts.map((c, k) => ({ id: all[k].id, label: all[k].label, count: c })).filter((x) => x.count > 0),
    credits: best!.credits,
    priceCents: best!.price,
  }
}

export type MonthLineKey = 'stores' | 'edits' | 'photos' | 'videos' | 'reviews'

export interface AgencyCalcResult {
  lines: { key: MonthLineKey; count: number; credits: number }[]
  credits: number
  mix: PackMix
  hostingCents: number
  /** what the month costs without Agency: packs + hosting */
  creditsWayCents: number
  agencyMonthlyCents: number
  /** the yearly Agency price spread over twelve months */
  agencyYearlyMonthCents: number
  /** which way is cheaper this month (yearly Agency counted as a month of it) */
  cheaper: 'credits' | 'agency' | 'equal'
  /** positive = Agency saves this much a month against credits (monthly Agency) */
  agencySavesCents: number
  /** how many times today's month Agency pays off (null when nothing is picked) */
  breakEvenFactor: number | null
  /** Agency's daily caps over 30 days that this month would pass */
  overFairUse: ('generations' | 'videoSeconds' | 'photos')[]
  /** Pro (PRO_PLAN, not for sale yet): its price + the packs and hosting beyond what it includes */
  pro: { cents: number; extraMix: PackMix; extraHostingCents: number }
  /** the cheapest of the three ways (ties: credits, then Pro) */
  best: 'credits' | 'pro' | 'agency'
}

const cents = (usd: number) => Math.round(usd * 100)

export function agencyCalc(raw: Partial<MonthInput>, opts: { packs?: CreditPack[] } = {}): AgencyCalcResult {
  const i = cleanMonth(raw)
  const lines = [
    { key: 'stores' as const, count: i.stores, credits: i.stores * CREDIT_COSTS.generate },
    { key: 'edits' as const, count: i.edits, credits: i.edits * CREDIT_COSTS.iterate },
    { key: 'photos' as const, count: i.photos, credits: photoCredits(i.photos) },
    { key: 'videos' as const, count: i.videos, credits: i.videos * videoCredits(i.videoSeconds, i.videoQuality) },
    { key: 'reviews' as const, count: i.reviews, credits: i.reviews * CREDIT_COSTS.qgent_swarm },
  ]
  const credits = lines.reduce((s, l) => s + l.credits, 0)
  const mix = cheapestMix(credits, opts.packs ?? CREDIT_PACKS)
  const hostingCents = i.hosted * cents(HOSTING_MONTHLY_USD)
  const creditsWayCents = mix.priceCents + hostingCents
  const agencyMonthlyCents = cents(AGENCY_MONTHLY_USD)
  const agencyYearlyMonthCents = Math.round(cents(AGENCY_ANNUAL_USD) / 12)
  const agencySavesCents = creditsWayCents - agencyMonthlyCents
  const cheaper = agencySavesCents > 0 ? 'agency' : agencySavesCents < 0 ? 'credits' : 'equal'
  const breakEvenFactor = creditsWayCents > 0 ? agencyMonthlyCents / creditsWayCents : null
  const days = 30
  const overFairUse: AgencyCalcResult['overFairUse'] = []
  if (i.stores > AGENCY_FAIR_USE.generationsPerDay * days) overFairUse.push('generations')
  if (i.videos * i.videoSeconds > AGENCY_FAIR_USE.qadsVideoSecondsPerDay * days) overFairUse.push('videoSeconds')
  if (i.photos > AGENCY_FAIR_USE.qadsPhotosPerDay * days) overFairUse.push('photos')
  const extraMix = cheapestMix(Math.max(0, credits - PRO_PLAN.credits), opts.packs ?? CREDIT_PACKS)
  const extraHostingCents = Math.max(0, i.hosted - PRO_PLAN.hostedStores) * cents(HOSTING_MONTHLY_USD)
  const proCents = cents(PRO_PLAN.monthlyUsd) + extraMix.priceCents + extraHostingCents
  const best = creditsWayCents === 0 || (creditsWayCents <= proCents && creditsWayCents <= agencyMonthlyCents)
    ? 'credits'
    : proCents <= agencyMonthlyCents ? 'pro' : 'agency'
  return {
    pro: { cents: proCents, extraMix, extraHostingCents },
    best,
    lines: lines.filter((l) => l.count > 0),
    credits,
    mix,
    hostingCents,
    creditsWayCents,
    agencyMonthlyCents,
    agencyYearlyMonthCents,
    cheaper,
    agencySavesCents,
    breakEvenFactor,
    overFairUse,
  }
}

/** „Agency se vyplatí od …“ — how many of ONE thing a month cost as much as monthly Agency, each
 *  on its own (credits bought in the cheapest mix; hosting per store). */
export function breakEvenUnits(): { key: 'finalVideos' | 'stores' | 'hosted'; count: number }[] {
  const target = cents(AGENCY_MONTHLY_USD)
  const units = (costOf: (n: number) => number) => {
    let lo = 1
    let hi = 1
    while (costOf(hi) < target) hi *= 2
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (costOf(mid) >= target) hi = mid
      else lo = mid + 1
    }
    return lo
  }
  const byCredits = (per: number) => (n: number) => cheapestMix(n * per).priceCents
  return [
    { key: 'finalVideos', count: units(byCredits(videoCredits(5, 'final'))) },
    { key: 'stores', count: units(byCredits(CREDIT_COSTS.generate)) },
    { key: 'hosted', count: units((n) => n * cents(HOSTING_MONTHLY_USD)) },
  ]
}

/** Quick picks: three typical months. */
export const MONTH_PRESETS: { id: 'freelancer' | 'studio' | 'agency'; input: Partial<MonthInput> }[] = [
  { id: 'freelancer', input: { stores: 2, edits: 40, photos: 24, videos: 4, videoSeconds: 5, videoQuality: 'final', reviews: 2, hosted: 3 } },
  { id: 'studio', input: { stores: 8, edits: 150, photos: 80, videos: 20, videoSeconds: 10, videoQuality: 'final', reviews: 8, hosted: 12 } },
  { id: 'agency', input: { stores: 25, edits: 400, photos: 250, videos: 60, videoSeconds: 10, videoQuality: 'final', reviews: 25, hosted: 40 } },
]
