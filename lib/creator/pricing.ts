// Content Creator — what one piece costs us and what it costs in credits. Pure; every number has its
// source and date. Credits = (our cost × (1 + margin)) / the cheapest net credit, rounded up, so the
// price never goes below cost (tested). The UI only ever shows creatorQuote().
import { USD_PER_CREDIT_FLOOR, HIGGSFIELD_MODELS } from '../qads/pricing.ts'
import { CREATOR_FORMATS, type JobSettings } from './model.ts'

// Claude Fable 5.2 — $8 input / $40 output per million tokens (Anthropic model table, checked
// 2026-12-22). Thinking is billed as output.
export const FABLE = { model: 'claude-fable-5-2', inUsdPerM: 8, outUsdPerM: 40 } as const

// Token budgets the pipeline actually sends (frames are ≤ 1024 px JPEGs ≈ 800 tokens each) and the
// output we expect at max effort, incl. thinking. Real usage is logged per job (creator_jobs.cost)
// so these can be re-tuned from data.
export const FABLE_BUDGET = {
  analyze: { inTokens: 22_000, outTokens: 30_000 },
  iterate: { inTokens: 12_000, outTokens: 16_000 },
} as const

// Seedance 2.5 reference-to-video (dash.higgsfield.ai/models/bytedance/seedance-2.5/reference-to-video/llms.txt,
// checked 2026-12-22): with a video reference 480p $0.1387/s, 1080p $0.7858/s; images only
// $0.1177/s and $0.6518/s. Finalising a draft bills the 1080p rate of the same input kind.
export const SEEDANCE = {
  slug: 'bytedance/seedance-2.5/reference-to-video',
  draft: { withVideo: 0.1387, imagesOnly: 0.1177 },
  final: { withVideo: 0.7858, imagesOnly: 0.6518 },
} as const

// The text check reads a few frames with MODELS.intake (Sonnet 4.6, $3 / $15): ~6 frames + a short
// JSON answer, rounded up.
export const CHECK_USD = 0.05

/** Our margin on top of cost (covers the one automatic retry and failed attempts). */
export const CREATOR_MARGIN = 0.25

export const toCredits = (usd: number) => Math.max(1, Math.ceil((usd * (1 + CREATOR_MARGIN)) / USD_PER_CREDIT_FLOOR - 1e-9))

export const fableUsd = (inTokens: number, outTokens: number) =>
  (inTokens * FABLE.inUsdPerM + outTokens * FABLE.outUsdPerM) / 1_000_000

export interface CreatorQuote {
  credits: number
  usd: number
  parts: { fable: number; render: number; check: number }
}

/**
 * The price of one step:
 *  - 'create'   = Fable analysis + prompt + caption, then the draft (480p video / photos) and the check
 *  - 'iterate'  = a shorter Fable call that rewrites the prompt, then the same render + check
 *  - 'rerender' = the user's own edited prompt: render + check only, no Fable
 *  - 'final'    = the 1080p final of a video draft (same prompt and motion)
 */
export function creatorQuote(step: 'create' | 'iterate' | 'rerender' | 'final', s: JobSettings, hasVideoInput: boolean): CreatorQuote {
  const f = CREATOR_FORMATS[s.format]
  let fable = 0
  if (step === 'create') fable = fableUsd(FABLE_BUDGET.analyze.inTokens, FABLE_BUDGET.analyze.outTokens)
  if (step === 'iterate') fable = fableUsd(FABLE_BUDGET.iterate.inTokens, FABLE_BUDGET.iterate.outTokens)
  let render = 0
  if (s.kind === 'video') {
    const rate = step === 'final' ? SEEDANCE.final : SEEDANCE.draft
    render = (hasVideoInput ? rate.withVideo : rate.imagesOnly) * Math.max(f.seconds.min, s.seconds)
  } else if (step !== 'final') {
    render = HIGGSFIELD_MODELS.image.usdPerUnit * Math.max(1, s.slides)
  }
  const check = step === 'final' ? 0 : CHECK_USD
  const usd = fable + render + check
  return { credits: toCredits(usd), usd: Number(usd.toFixed(4)), parts: { fable: Number(fable.toFixed(4)), render: Number(render.toFixed(4)), check } }
}

/** Real cost of a job from what the API reported — logged, never charged. */
export function actualUsd(c: { fableIn?: number; fableOut?: number; renderUsd?: number; checkUsd?: number }): number {
  return Number((fableUsd(c.fableIn ?? 0, c.fableOut ?? 0) + (c.renderUsd ?? 0) + (c.checkUsd ?? 0)).toFixed(4))
}

/** Seedance draft rate actually billed for this render (for the cost log). */
export function renderUsd(s: JobSettings, hasVideoInput: boolean, quality: 'draft' | 'final'): number {
  if (s.kind === 'image') return quality === 'final' ? 0 : HIGGSFIELD_MODELS.image.usdPerUnit * s.slides
  const rate = quality === 'final' ? SEEDANCE.final : SEEDANCE.draft
  return (hasVideoInput ? rate.withVideo : rate.imagesOnly) * s.seconds
}

export const CREATOR_JOBS_PER_HOUR = 12
