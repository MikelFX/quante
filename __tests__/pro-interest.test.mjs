// Pro (149 USD, owner 2026-12-17) in the Agency calculator + the interest test. Not for sale.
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
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const A = await import('../lib/agency-calc.ts')
const I = await import('../lib/pro-interest.ts')
const { PRO_PLAN, HOSTING_MONTHLY_USD, AGENCY_MONTHLY_USD } = await import('../lib/config.ts')

test('Pro is the approved middle tier and not for sale', () => {
  assert.deepEqual({ ...PRO_PLAN }, { monthlyUsd: 149, credits: 1200, hostedStores: 3, forSale: false })
  assert.ok(PRO_PLAN.monthlyUsd * 100 / PRO_PLAN.credits >= 12, 'a credit in Pro stays ≥ 0.12 USD')
})

test('Pro price = plan + packs beyond its credits + hosting beyond its stores', () => {
  const inside = A.agencyCalc({ edits: 1000, hosted: 3 })
  assert.equal(inside.pro.cents, PRO_PLAN.monthlyUsd * 100)
  const over = A.agencyCalc({ edits: 1500, hosted: 5 })
  assert.equal(over.pro.extraMix.priceCents, A.cheapestMix(300).priceCents)
  assert.equal(over.pro.extraHostingCents, 2 * Math.round(HOSTING_MONTHLY_USD * 100))
  assert.equal(over.pro.cents, 14900 + over.pro.extraMix.priceCents + over.pro.extraHostingCents)
})

test('best way: credits for a small month, Pro in the middle, Agency for a big one', () => {
  assert.equal(A.agencyCalc({ edits: 20 }).best, 'credits')
  assert.equal(A.agencyCalc({}).best, 'credits')
  const by = Object.fromEntries(A.MONTH_PRESETS.map((p) => [p.id, A.agencyCalc(p.input)]))
  assert.equal(by.freelancer.best, 'credits')
  assert.equal(by.studio.best, 'pro')
  assert.equal(by.agency.best, 'agency')
  for (const p of A.MONTH_PRESETS) {
    const r = A.agencyCalc(p.input)
    const min = Math.min(r.creditsWayCents, r.pro.cents, AGENCY_MONTHLY_USD * 100)
    const pick = { credits: r.creditsWayCents, pro: r.pro.cents, agency: AGENCY_MONTHLY_USD * 100 }[r.best]
    assert.equal(pick, min, p.id)
  }
})

test('interest events are cleaned, nothing personal', () => {
  assert.equal(I.cleanInterest(null), null)
  assert.equal(I.cleanInterest({ plan: 'agency', event: 'view' }), null)
  assert.equal(I.cleanInterest({ plan: 'pro', event: 'buy' }), null)
  assert.deepEqual(I.cleanInterest({ plan: 'pro', event: 'click', locale: 'xx', credits: 1601, hosted: 12, email: 'a@b.c' }),
    { plan: 'pro', event: 'click', locale: 'cs', credits_bucket: 1600, hosted: 12 })
  assert.deepEqual(I.interestSummary([{ event: 'view' }, { event: 'view' }, { event: 'click' }]), { views: 2, clicks: 1, rate: 0.5 })
  assert.equal(I.interestSummary([]).rate, null)
})

test('wiring: the calculator asks honestly, the route stores no IP, Stripe untouched', () => {
  const ui = read('app/(home)/_components/tools/MonthCalc.tsx')
  assert.match(ui, /Pro isn’t on sale yet\./)
  assert.match(ui, /only counts your interest, you pay nothing/)
  assert.match(ui, /\/api\/pricing\/interest/)
  assert.doesNotMatch(ui, /\b149\b|\b1200\b/)
  const route = read('app/api/pricing/interest/route.ts')
  assert.match(route, /hashIp\(ip\)/)
  assert.doesNotMatch(route, /ip:\s*ip|\bip,\s*\n/)
  assert.match(read('supabase/migration-pro-interest.sql'), /enable row level security/)
  assert.doesNotMatch(read('lib/credit-packs.ts') + read('app/api/stripe/checkout/route.ts'), /PRO_PLAN/)
})
