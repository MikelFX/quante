// Discounts (owner 2026-12-05): permanent pack bonus, the time-limited holiday offer and yearly
// Agency. Every one must be real — no invented "was" prices, a countdown to the offer's true
// end, the bonus granted by when the checkout was opened, savings never overstated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const packs = await import('../lib/credit-packs.ts')
const config = await import('../lib/config.ts')
const qads = await import('../lib/qads/pricing.ts')
const { quantePricing, quanteOffers, promoLastDayCs, promoFirstDayCs } = await import('../content/assetra/quante-pricing.ts')
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

const { CREDIT_PACKS, CREDIT_PROMO } = packs
const start = Date.parse(CREDIT_PROMO.startsAt)
const end = Date.parse(CREDIT_PROMO.endsAt)

test('the holiday offer is a fixed window that ends at Prague midnight', () => {
  assert.ok(end > start)
  assert.ok(end - start <= 31 * 86400000, 'at most a month')
  assert.equal(promoFirstDayCs(), '5. 12. 2026')
  assert.equal(promoLastDayCs(), '31. 12. 2026')
  assert.equal(new Date(end).toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), '00:00')
  assert.equal(packs.isCreditPromoActive(new Date(start - 1)), false)
  assert.equal(packs.isCreditPromoActive(new Date(start)), true)
  assert.equal(packs.isCreditPromoActive(new Date(end - 1)), true)
  assert.equal(packs.isCreditPromoActive(new Date(end)), false)
})

test('a purchase grants base + permanent bonus (+ offer bonus inside the window)', () => {
  const inside = new Date(start + 3600000)
  const after = new Date(end + 1)
  for (const p of CREDIT_PACKS) {
    const standard = p.credits + (p.bonusCredits ?? 0)
    assert.equal(packs.packStandardCredits(p), standard)
    assert.equal(packs.packTotalCredits(p, after), standard)
    assert.equal(packs.packTotalCredits(p, inside), standard + Math.round((p.credits * CREDIT_PROMO.percent) / 100))
  }
  assert.deepEqual(CREDIT_PACKS.map((p) => p.bonusCredits ?? 0), [0, 10, 50])
})

test('bigger packs stay cheaper per credit and the permanent bonus never sells video below cost', () => {
  const per = CREDIT_PACKS.map((p) => p.priceCents / packs.packStandardCredits(p))
  for (let i = 1; i < per.length; i++) assert.ok(per[i] < per[i - 1])
  // Cheapest credit after Stripe's 2.9 % + $0.30, permanent bonus included.
  const net = Math.min(...CREDIT_PACKS.map((p) => (p.priceCents / 100 * 0.971 - 0.3) / packs.packStandardCredits(p)))
  assert.ok(qads.QADS_GENERATOR_CREDIT_COSTS.videoPerSecond * net >= qads.HIGGSFIELD_MODELS.video.usdPerUnit)
})

test('the webhook grants by the checkout session\'s creation time and records the whole grant', () => {
  const src = read('app/api/stripe/webhook/route.ts')
  assert.match(src, /packTotalCredits\(pack, new Date\(\(session\.created/)
  assert.match(src, /grantCredits\(userId, credits, 'purchase'/)
  assert.match(src, /\n\s+credits, \/\/ everything granted/)
  assert.doesNotMatch(src, /grantCredits\(userId, pack\.credits/)
})

test('yearly Agency is ten months, savings are rounded down', () => {
  assert.equal(config.AGENCY_ANNUAL_USD, config.AGENCY_MONTHLY_USD * 10)
  assert.equal(quanteOffers.agencyMonthsFree, 2)
  assert.equal(quanteOffers.agencySaveUsd, config.AGENCY_MONTHLY_USD * 2)
  assert.equal(config.annualSavingsPercent(699, 6990), 16) // 16.67 % — never "17 %"
  assert.equal(config.annualSavingsPercent(9.99, 99), 17) // 17.4 %
  const route = read('app/api/stripe/agency-checkout/route.ts')
  assert.match(route, /recurring: \{ interval: 'year' \}/)
  assert.match(route, /unit_amount: AGENCY_ANNUAL_USD \* 100/)
})

test('no invented "was" prices: struck-through numbers are only the real standard ones', () => {
  const ui = read('app/(site)/_components/quante/QuantePricing.tsx')
  const struck = [...ui.matchAll(/<s>\{([^}]+)\}<\/s>/g)].map((m) => m[1]).sort()
  // Only the real standard values may be struck (2026-12-18: the credits cell became one sum, so
  // only the per-credit price is still struck).
  assert.ok(struck.length > 0 && struck.every((v) => ['pack.perCredit', 'pack.standard'].includes(v)), struck.join())
  for (const p of quantePricing.packs) assert.ok(p.promoTotal > p.standard && p.promoPerCreditCents <= p.perCreditCents)
})
