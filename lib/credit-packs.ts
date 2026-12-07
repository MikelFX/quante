// Credit packs — single source of truth for the pack ladder.
//
// Prices and pack sizes only. Every "$0.XX / credit" caption and every
// "N full store generations" caption is COMPUTED in the helper functions
// below (getPerCreditDisplay, getGenerationsCaption, getPackDescription)
// so the display numbers can never drift from the price numbers by hand
// typo. The pricing page, the homepage pricing preview, the /pricing
// FAQ and the Stripe checkout description all pull display strings via
// lib/pricing.ts, which re-exports these helpers alongside CREDIT_COSTS.
//
// Ladder inverted per audit brief: larger packs are cheaper per credit,
// not more expensive. Values are the brief's confirmed defaults.
//
// Stripe wiring: /api/stripe/checkout creates each session with
// ad-hoc price_data (unit_amount + description), not a pre-created
// Stripe Price ID — so bumping pack.credits here is enough to change
// what a customer receives when they buy. Old checkout Sessions
// completed before this deploy have their credit grant recorded in
// metadata.credits from the pack values in effect at that moment;
// no user data is retroactively touched.

import { CREDIT_COSTS } from './config'

export interface CreditPack {
  id: string
  credits: number
  label: string
  priceCents: number
  priceDisplay: string
  popular?: boolean
  /** Credits added free to every purchase of this pack (owner 2026-12-05). The price is unchanged. */
  bonusCredits?: number
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: 'starter', credits:  50, label: 'Starter', priceCents:  999, priceDisplay: '$9.99' },
  { id: 'builder', credits: 150, label: 'Builder', priceCents: 2499, priceDisplay: '$24.99', popular: true, bonusCredits: 10 },
  { id: 'studio',  credits: 500, label: 'Studio',  priceCents: 6999, priceDisplay: '$69.99', bonusCredits: 50 },
]

// ─── Time-limited offer (owner 2026-12-05) ────────────────────────────────────
// Extra credits on every pack between startsAt and endsAt (UTC instants; endsAt is
// exclusive — 1 Jan 2027 00:00 Prague). Prices never change, so no "was" price and no
// 30-day lowest-price rule apply; the countdown on the site counts to endsAt, and the
// offer really ends then: the webhook grants the bonus by the checkout session's own
// creation time, never by the time the payment arrives. Don't move endsAt once live,
// and don't start the same offer again right after it ends.
export const CREDIT_PROMO = {
  id: 'holiday-2026',
  percent: 20,
  startsAt: '2026-12-04T23:00:00Z',
  endsAt: '2026-12-31T23:00:00Z',
} as const

export function isCreditPromoActive(at: Date = new Date()): boolean {
  const t = at.getTime()
  return t >= Date.parse(CREDIT_PROMO.startsAt) && t < Date.parse(CREDIT_PROMO.endsAt)
}

/** Extra credits from the time-limited offer (a share of the pack's base credits), 0 outside it. */
export function promoBonusCredits(pack: CreditPack, at: Date = new Date()): number {
  return isCreditPromoActive(at) ? Math.round((pack.credits * CREDIT_PROMO.percent) / 100) : 0
}

/** Credits that always come with the pack: base + permanent bonus. */
export function packStandardCredits(pack: CreditPack): number {
  return pack.credits + (pack.bonusCredits ?? 0)
}

/** Every credit a purchase made at `at` grants: base + permanent bonus + offer bonus. */
export function packTotalCredits(pack: CreditPack, at: Date = new Date()): number {
  return packStandardCredits(pack) + promoBonusCredits(pack, at)
}

/** "$0.XX / credit" caption, computed from priceCents / credits. */
export function getPerCreditDisplay(pack: CreditPack): string {
  const perCredit = pack.priceCents / 100 / packStandardCredits(pack)
  return `$${perCredit.toFixed(2)} / credit`
}

/** "N full store generations" caption, computed from CREDIT_COSTS.generate. */
export function getGenerationsCaption(pack: CreditPack): string {
  const n = Math.floor(packStandardCredits(pack) / CREDIT_COSTS.generate)
  return `${n} full store generation${n === 1 ? '' : 's'}`
}

/** Short pack description used on Stripe product_data + as the card sub-copy. */
export function getPackDescription(pack: CreditPack, at: Date = new Date()): string {
  const extra = packTotalCredits(pack, at) - pack.credits
  const parts = extra > 0 ? `${pack.credits} + ${extra} bonus` : `${pack.credits}`
  return `${packTotalCredits(pack, at)} credits (${parts}) — ${getGenerationsCaption(pack)}`
}
