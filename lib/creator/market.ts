// Content Creator — the rules of the design library. Pure: what a design may cost, how a payment is
// split, who may use, rate and publish what. The server (library.ts) and the pages use the same rules.
// Tested in __tests__/creator-library.test.mjs.

/** Paid designs: off = only free ones can be offered and no price is shown anywhere. */
export const PAID_DESIGNS = true
/** Our share of every payment for a design; the author gets the rest in credits. */
export const LIBRARY_FEE = 0.2
/** The author's credits wait this long, so a refund or a report can still stop them. */
export const PAYOUT_DAYS = 14

export const PRICE_TYPES = ['free', 'one_time', 'per_use'] as const
export type PriceType = (typeof PRICE_TYPES)[number]
export const PRICE_LIMITS: Record<Exclude<PriceType, 'free'>, { min: number; max: number }> = { one_time: { min: 5, max: 2000 }, per_use: { min: 2, max: 200 } }

export function normalizePrice(raw: { type?: unknown; credits?: unknown }): { type: PriceType; credits: number } {
  const type = PAID_DESIGNS && PRICE_TYPES.includes(raw.type as PriceType) ? (raw.type as PriceType) : 'free'
  if (type === 'free') return { type, credits: 0 }
  const { min, max } = PRICE_LIMITS[type]
  const n = Math.round(Number(raw.credits))
  return { type, credits: Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min }
}

/** Whole credits only; what does not divide goes to the fee, so the two always add up to the price. */
export function split(price: number): { author: number; fee: number } {
  const author = Math.floor(price * (1 - LIBRARY_FEE) + 1e-9)
  return { author, fee: price - author }
}

export const cleanAuthor = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '')

export type ListingStatus = 'pending' | 'approved' | 'rejected' | 'removed' | 'withdrawn'

/** Why a design cannot be offered (null = it can). A copy of somebody's library design stays private. */
export function publishBlock(d: { copiedFromLibrary: boolean; author: string; listing: ListingStatus | null }): 'copy' | 'author' | 'removed' | null {
  if (d.copiedFromLibrary) return 'copy'
  if (d.listing === 'removed') return 'removed'
  if (d.author.length < 2) return 'author'
  return null
}

/** Only people who have the design, made something with it and did not write it. */
export const mayRate = (p: { isAuthor: boolean; has: boolean; finishedWithIt: boolean }) => !p.isAuthor && p.has && p.finishedWithIt

export type SortBy = 'uses' | 'rating' | 'price' | 'new'
export const SORTS: SortBy[] = ['uses', 'rating', 'price', 'new']

/** Average only once there is something to average. */
export const ratingOf = (sum: number, count: number) => (count > 0 ? Math.round((sum / count) * 10) / 10 : null)
