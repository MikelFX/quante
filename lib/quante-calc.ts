// What people want to do, in credits and in the pack that covers it (the receipt on /studio,
// app/(home)/_components/Receipt.tsx; the month calculator on /agencies reads videoCredits and
// photoCredits through lib/agency-calc.ts). Every number comes from the code that charges —
// CREDIT_COSTS, computeGeneratorCost (preparation fee included), the credit packs — never typed.
// Pure: no clock, no I/O; the holiday bonus is passed in by the caller. Tested in
// __tests__/tool-pages.test.mjs.
import { CREDIT_COSTS } from './config.ts'
import { CREDIT_PACKS, packStandardCredits, type CreditPack } from './credit-packs.ts'
import { QADS_GENERATOR_CREDIT_COSTS as QADS, computeGeneratorCost } from './qads/pricing.ts'

export type VideoQuality = 'preview' | 'final'
export const CALC_SECONDS = [5, 10, 15] as const
/** Most photos one run makes: 4 formats × 4 variants. */
const PHOTOS_PER_GENERATION = 16

/** Credits of one ad video (its own generation, preparation included). */
export function videoCredits(seconds: number, quality: VideoQuality): number {
  return computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: seconds, videoQuality: quality }).totalCredits
}

/** Credits of n ad photos: as few runs as possible (16 photos each at most, 4 formats ×
 *  4 variants), each with its preparation fee — the same sum computeGeneratorCost gives per run. */
export function photoCredits(n: number): number {
  let total = 0
  for (let left = Math.max(0, Math.floor(n)); left > 0; left -= PHOTOS_PER_GENERATION) {
    const k = Math.min(left, PHOTOS_PER_GENERATION)
    total += k * QADS.imagePerVariant + QADS.strategyPerGeneration
  }
  return total
}

/** The pack to buy: `count` of one kind, together `credits` for `priceCents`. */
export interface PackPick { id: string; label: string; count: number; credits: number; priceCents: number }

/** The cheapest number of one pack kind that covers `need` credits (ties: fewer packs). */
export function cheapestPack(need: number, packs: CreditPack[], promoPercent = 0): PackPick | null {
  let best: PackPick | null = null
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
  /** the cheapest way to buy `need` with one kind of pack, or null when nothing has to be bought */
  pack: PackPick | null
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
