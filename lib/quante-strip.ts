// Which strip sits above the Quante header (quantecode.com, /qads). Pure, client-safe.
// Owner 2026-12-21: „Vánoční +20 % kreditů končí 31. 12.; mít připravený novoroční banner ve stejném
// stylu ušetří prázdné místo v horní liště od 1. ledna.“ The holiday offer (CREDIT_PROMO) runs until
// its own end; the January strip starts exactly then and invites stores into the founders' program
// (§13zza) — an offer that really exists, with its seats read from the database. It promises no
// discount and has no countdown: Czech consumer law (§13v) forbids a fake one, and the same credit
// offer must not restart right after it ended.
import { CREDIT_PROMO, isCreditPromoActive } from './credit-packs'

export const FOUNDERS_STRIP = {
  id: 'founders-2027-01',
  /** Starts the moment the holiday offer ends (Prague midnight, 1 January 2027). */
  startsAt: CREDIT_PROMO.endsAt,
  /** Exclusive: Prague midnight, 1 February 2027. */
  endsAt: '2027-01-31T23:00:00Z',
} as const

export type StripKind = 'promo' | 'founders' | null

export function stripKind(at: Date = new Date()): StripKind {
  if (isCreditPromoActive(at)) return 'promo'
  const t = at.getTime()
  if (t >= Date.parse(FOUNDERS_STRIP.startsAt) && t < Date.parse(FOUNDERS_STRIP.endsAt)) return 'founders'
  return null
}

/** The seats part of GET /api/founders, cleaned: shown only while the program is set up and not full. */
export interface StripSeats { seats: number; left: number; perkMonths: number }
export function stripSeats(raw: unknown): StripSeats | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)
  const seats = n(o.seats), left = n(o.left), perk = n(o.perkMonths)
  if (o.setUp !== true || o.full === true || seats === null || left === null || left === 0 || left > seats) return null
  return { seats, left, perkMonths: perk ?? 0 }
}
