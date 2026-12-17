// Interest test for the Pro tier (owner 2026-12-17, PRO_PLAN in lib/config.ts): the Agency page's
// calculator records once per visitor a day that Pro came out cheapest for them ('view') and that
// they pressed „I'm interested“ ('click'). Nothing personal: an IP hash cut to 32 chars, the
// locale, and the month they entered rounded into buckets. Pure — the route is
// app/api/pricing/interest. Tested in __tests__/pro-interest.test.mjs.
export const INTEREST_EVENTS = ['view', 'click'] as const
export type InterestEvent = (typeof INTEREST_EVENTS)[number]
export const INTEREST_LOCALES = ['cs', 'en', 'de', 'ru'] as const

export interface InterestRow {
  plan: 'pro'
  event: InterestEvent
  locale: (typeof INTEREST_LOCALES)[number]
  /** credits of the month, rounded down to a hundred, capped */
  credits_bucket: number
  hosted: number
}

const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)))

/** Clean a body from the browser (data, never trusted): null when it is not an interest event. */
export function cleanInterest(body: unknown): InterestRow | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (b.plan !== 'pro') return null
  if (!(INTEREST_EVENTS as readonly unknown[]).includes(b.event)) return null
  const locale = (INTEREST_LOCALES as readonly unknown[]).includes(b.locale) ? (b.locale as InterestRow['locale']) : 'cs'
  return {
    plan: 'pro',
    event: b.event as InterestEvent,
    locale,
    credits_bucket: Math.floor(int(b.credits, 100_000) / 100) * 100,
    hosted: int(b.hosted, 300),
  }
}

/** Click-through: clicks / views, per event counts (for Admin). */
export function interestSummary(rows: { event: string }[]) {
  const views = rows.filter((r) => r.event === 'view').length
  const clicks = rows.filter((r) => r.event === 'click').length
  return { views, clicks, rate: views ? clicks / views : null }
}
