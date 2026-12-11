// The pricing calculator on the Quante overview (owner 2026-12-10: „malá kalkulačka typu ‚e-shop a
// tři videa = tento balíček‘“). Every number comes from the code that charges — CREDIT_COSTS,
// computeGeneratorCost (Qads, preparation fee included), the credit packs — never typed. Pure: no
// clock, no I/O; the holiday bonus is passed in by the caller. Tested in __tests__/quante-calc.test.mjs.
import { CREDIT_COSTS } from './config.ts'
import { CREDIT_PACKS, packStandardCredits, type CreditPack } from './credit-packs.ts'
import { QADS_GENERATOR_CREDIT_COSTS as QADS, computeGeneratorCost } from './qads/pricing.ts'

export type VideoQuality = 'preview' | 'final'

export interface CalcInput {
  /** generated stores (Generate, or a store built from a Qscan scan — the same price) */
  stores: number
  /** chat edits */
  edits: number
  /** ad photos */
  photos: number
  /** ad videos, each its own generation */
  videos: number
  videoSeconds: number
  videoQuality: VideoQuality
  /** reviews by the 20 Qgent agents */
  reviews: number
  /** count the welcome credits of a new account */
  useFree: boolean
}

export const CALC_LIMITS = { stores: 10, edits: 50, photos: 48, videos: 20, reviews: 10 } as const
export const CALC_SECONDS = [5, 10, 15] as const
/** Most photos one Qads generation makes: 4 formats × 4 variants. */
const PHOTOS_PER_GENERATION = 16

const clamp = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)))

export function cleanCalc(i: Partial<CalcInput>): CalcInput {
  return {
    stores: clamp(i.stores, CALC_LIMITS.stores),
    edits: clamp(i.edits, CALC_LIMITS.edits),
    photos: clamp(i.photos, CALC_LIMITS.photos),
    videos: clamp(i.videos, CALC_LIMITS.videos),
    videoSeconds: (CALC_SECONDS as readonly number[]).includes(Number(i.videoSeconds)) ? Number(i.videoSeconds) : 5,
    videoQuality: i.videoQuality === 'final' ? 'final' : 'preview',
    reviews: clamp(i.reviews, CALC_LIMITS.reviews),
    useFree: i.useFree !== false,
  }
}

/** Credits of one ad video (its own generation, preparation included). */
export function videoCredits(seconds: number, quality: VideoQuality): number {
  return computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: seconds, videoQuality: quality }).totalCredits
}

/** Credits of n ad photos: as few Qads generations as possible (16 photos each at most, 4 formats ×
 *  4 variants), each with its preparation fee — the same sum computeGeneratorCost gives per run. */
export function photoCredits(n: number): number {
  let total = 0
  for (let left = Math.max(0, Math.floor(n)); left > 0; left -= PHOTOS_PER_GENERATION) {
    const k = Math.min(left, PHOTOS_PER_GENERATION)
    total += k * QADS.imagePerVariant + QADS.strategyPerGeneration
  }
  return total
}

export interface CalcLine { key: 'stores' | 'edits' | 'photos' | 'videos' | 'reviews'; count: number; credits: number }

export interface CalcResult {
  lines: CalcLine[]
  total: number
  free: number
  /** credits to buy after the free ones */
  need: number
  /** the cheapest way to buy `need` with one kind of pack, or null when nothing has to be bought */
  pack: { id: string; label: string; count: number; credits: number; priceCents: number } | null
}

export function calculate(raw: Partial<CalcInput>, opts: { packs?: CreditPack[]; promoPercent?: number } = {}): CalcResult {
  const i = cleanCalc(raw)
  const lines: CalcLine[] = [
    { key: 'stores', count: i.stores, credits: i.stores * CREDIT_COSTS.generate },
    { key: 'edits', count: i.edits, credits: i.edits * CREDIT_COSTS.iterate },
    { key: 'photos', count: i.photos, credits: photoCredits(i.photos) },
    { key: 'videos', count: i.videos, credits: i.videos * videoCredits(i.videoSeconds, i.videoQuality) },
    { key: 'reviews', count: i.reviews, credits: i.reviews * CREDIT_COSTS.qgent_swarm },
  ]
  const total = lines.reduce((s, l) => s + l.credits, 0)
  const free = i.useFree ? CREDIT_COSTS.welcome_grant : 0
  const need = Math.max(0, total - free)
  return { lines: lines.filter((l) => l.count > 0), total, free, need, pack: need ? cheapestPack(need, opts.packs ?? CREDIT_PACKS, opts.promoPercent ?? 0) : null }
}

/** The cheapest number of one pack kind that covers `need` credits (ties: fewer packs). */
export function cheapestPack(need: number, packs: CreditPack[], promoPercent = 0) {
  let best: CalcResult['pack'] = null
  for (const p of packs) {
    const credits = packStandardCredits(p) + Math.round((p.credits * promoPercent) / 100)
    const count = Math.max(1, Math.ceil(need / credits))
    const price = count * p.priceCents
    if (!best || price < best.priceCents || (price === best.priceCents && count < best.count)) {
      best = { id: p.id, label: p.label, count, credits: count * credits, priceCents: price }
    }
  }
  return best
}

/** The quick picks over the calculator: what people ask most. */
export const CALC_PRESETS: { id: string; input: Partial<CalcInput> }[] = [
  { id: 'store3videos', input: { stores: 1, edits: 5, videos: 3, videoSeconds: 5, videoQuality: 'final' } },
  { id: 'storePhotos', input: { stores: 1, edits: 10, photos: 12 } },
  { id: 'moveReview', input: { stores: 1, reviews: 1, edits: 5 } },
  { id: 'adsOnly', input: { photos: 8, videos: 2, videoSeconds: 10, videoQuality: 'preview' } },
]

/** „Co chci udělat“ (owner 2026-12-11: the 16 price rows on a phone → one answer: „e-shop 10 + finální
 *  5s video 33 = 43 kreditů, 12 je zdarma, stačí balíček 60“). Each goal is one thing people do, its
 *  credits read from the charging code like everything above. */
export const CALC_GOALS = [
  { id: 'store', credits: () => CREDIT_COSTS.generate },
  { id: 'move', credits: () => CREDIT_COSTS.generate },
  { id: 'edits', credits: () => 10 * CREDIT_COSTS.iterate },
  { id: 'review', credits: () => CREDIT_COSTS.qgent_swarm },
  { id: 'photos', credits: () => photoCredits(8) },
  { id: 'preview', credits: () => videoCredits(5, 'preview') },
  { id: 'final', credits: () => videoCredits(5, 'final') },
] as const
export type CalcGoalId = (typeof CALC_GOALS)[number]['id']
export const DEFAULT_GOALS: CalcGoalId[] = ['store', 'final']

export interface GoalResult {
  lines: { id: CalcGoalId; credits: number }[]
  total: number
  free: number
  need: number
  pack: CalcResult['pack']
}

/** The picked goals summed, the welcome credits taken off, and the cheapest pack that covers the rest. */
export function goalCalc(ids: readonly string[], opts: { packs?: CreditPack[]; promoPercent?: number; useFree?: boolean } = {}): GoalResult {
  const picked = new Set(ids)
  const lines = CALC_GOALS.filter((g) => picked.has(g.id)).map((g) => ({ id: g.id, credits: g.credits() }))
  const total = lines.reduce((s, l) => s + l.credits, 0)
  const free = opts.useFree === false ? 0 : Math.min(total, CREDIT_COSTS.welcome_grant)
  const need = Math.max(0, total - free)
  return { lines, total, free, need, pack: need ? cheapestPack(need, opts.packs ?? CREDIT_PACKS, opts.promoPercent ?? 0) : null }
}
