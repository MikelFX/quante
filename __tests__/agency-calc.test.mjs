// „Kdy se vyplatí Agency“ (owner 2026-12-14): a month with credits + hosting against Agency. Every
// number from the charging code; the calculator sits on the pricing of both languages.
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
const C = await import('../lib/quante-calc.ts')
const { CREDIT_COSTS, AGENCY_MONTHLY_USD, AGENCY_ANNUAL_USD, HOSTING_MONTHLY_USD, AGENCY_FAIR_USE } = await import('../lib/config.ts')
const { CREDIT_PACKS, packStandardCredits } = await import('../lib/credit-packs.ts')

/** Brute force over every pack count: the cheapest way to get `need` credits. */
function bruteCheapest(need) {
  const [a, b, c] = CREDIT_PACKS
  let best = Infinity
  for (let x = 0; x <= Math.ceil(need / packStandardCredits(a)) + 1; x++)
    for (let y = 0; y <= Math.ceil(need / packStandardCredits(b)) + 1; y++) {
      const left = need - x * packStandardCredits(a) - y * packStandardCredits(b)
      const z = Math.max(0, Math.ceil(left / packStandardCredits(c)))
      best = Math.min(best, x * a.priceCents + y * b.priceCents + z * c.priceCents)
    }
  return best
}

test('the cheapest mix of packs is really the cheapest and covers the need', () => {
  for (const need of [0, 1, 49, 50, 51, 60, 160, 161, 200, 549, 550, 551, 777, 1234, 2600, 4800]) {
    const m = A.cheapestMix(need)
    if (need === 0) { assert.equal(m.priceCents, 0); continue }
    assert.ok(m.credits >= need, `${need}: ${m.credits}`)
    assert.equal(m.priceCents, bruteCheapest(need), `need ${need}`)
    const sum = m.items.reduce((s, it) => s + it.count * packStandardCredits(CREDIT_PACKS.find((p) => p.id === it.id)), 0)
    assert.equal(sum, m.credits)
  }
})

test('a month is priced from the charging code', () => {
  const input = { stores: 2, edits: 30, photos: 16, videos: 3, videoSeconds: 10, videoQuality: 'final', reviews: 4, hosted: 5 }
  const r = A.agencyCalc(input)
  const credits = 2 * CREDIT_COSTS.generate + 30 * CREDIT_COSTS.iterate + C.photoCredits(16) + 3 * C.videoCredits(10, 'final') + 4 * CREDIT_COSTS.qgent_swarm
  assert.equal(r.credits, credits)
  assert.equal(r.hostingCents, 5 * Math.round(HOSTING_MONTHLY_USD * 100))
  assert.equal(r.creditsWayCents, A.cheapestMix(credits).priceCents + r.hostingCents)
  assert.equal(r.agencyMonthlyCents, AGENCY_MONTHLY_USD * 100)
  assert.equal(r.agencyYearlyMonthCents, Math.round((AGENCY_ANNUAL_USD * 100) / 12))
  assert.equal(r.cheaper, 'credits')
  assert.ok(Math.abs(r.breakEvenFactor - r.agencyMonthlyCents / r.creditsWayCents) < 1e-9)
})

test('the verdict flips where Agency becomes cheaper', () => {
  const small = A.agencyCalc({ hosted: 10 })
  assert.equal(small.cheaper, 'credits')
  const big = A.agencyCalc({ hosted: 80 })
  assert.equal(big.cheaper, 'agency')
  assert.ok(big.agencySavesCents > 0)
  const hosted = A.breakEvenUnits().find((u) => u.key === 'hosted').count
  assert.equal(A.agencyCalc({ hosted: hosted - 1 }).cheaper, 'credits')
  assert.notEqual(A.agencyCalc({ hosted }).cheaper, 'credits')
})

test('break-even units are the smallest counts that reach monthly Agency', () => {
  const target = AGENCY_MONTHLY_USD * 100
  const per = { finalVideos: C.videoCredits(5, 'final'), stores: CREDIT_COSTS.generate }
  for (const u of A.breakEvenUnits()) {
    const cost = (n) => (u.key === 'hosted' ? n * Math.round(HOSTING_MONTHLY_USD * 100) : A.cheapestMix(n * per[u.key]).priceCents)
    assert.ok(cost(u.count) >= target, u.key)
    assert.ok(cost(u.count - 1) < target, u.key)
  }
})

test('input is cleaned and Agency fair use is flagged', () => {
  const c = A.cleanMonth({ stores: -3, edits: 1e9, videoSeconds: 7, videoQuality: 'x', hosted: '4' })
  assert.equal(c.stores, 0)
  assert.equal(c.edits, A.MONTH_LIMITS.edits)
  assert.equal(c.videoSeconds, 5)
  assert.equal(c.videoQuality, 'final')
  assert.equal(c.hosted, 4)
  const over = A.agencyCalc({ videos: 500, videoSeconds: 15 })
  assert.ok(500 * 15 > AGENCY_FAIR_USE.qadsVideoSecondsPerDay * 30)
  assert.deepEqual(over.overFairUse, ['videoSeconds'])
  assert.deepEqual(A.agencyCalc({ videos: 10 }).overFairUse, [])
})

test('presets: a freelancer stays on credits, an agency month is cheaper with Agency', () => {
  const by = Object.fromEntries(A.MONTH_PRESETS.map((p) => [p.id, A.agencyCalc(p.input)]))
  assert.equal(by.freelancer.cheaper, 'credits')
  assert.equal(by.agency.cheaper, 'agency')
})

test('the calculator is on the Agency page (not the credit pricing), in both languages, with no typed prices', () => {
  // Owner 2026-12-16: Agency moved apart from the credit pricing to its own page.
  assert.match(read('app/(site)/_components/quante/AgencyPage.tsx'), /<AgencyCalc locale=\{locale\} \/>/)
  assert.doesNotMatch(read('app/(site)/_components/quante/QuantePricing.tsx'), /AgencyCalc|pz-agency glass|AgencyCta/)
  const ui = read('app/(site)/_components/quante/AgencyCalc.tsx')
  assert.match(ui, /cs: \{/)
  assert.match(ui, /en: \{/)
  assert.doesNotMatch(ui, /\b699\b|69[.,]99|9[.,]99|\b24[.,]99/)
  assert.doesNotMatch(read('lib/agency-calc.ts'), /\b699\b|69[.,]99|9[.,]99/)
  const css = read('app/(site)/site.css')
  const block = css.slice(css.indexOf('.ad .ac{'), css.indexOf('prefers-reduced-motion:reduce){.ad .ac-track'))
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgba?\(/i)
  assert.doesNotMatch(block, /--acc\b|--go\b/)
})
