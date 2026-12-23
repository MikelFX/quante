// The pages of the tools on assetradigital.agency (/studio, /ads, /audit, /edit, /sandbox, /agencies,
// app/(home), owner 2026-12-22) and the numbers they print: the receipt, the batch, the price list and
// the strip over the app. Everything comes from the code that charges or enforces it. CLAUDE.md §13zzg.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(/\.\w+$/.test(base) ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) return nextResolve(specifier + '.ts', context)
    return nextResolve(specifier, context)
  },
})
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const T = await import('../content/tools.ts')
const config = await import('../lib/config.ts')
const packs = await import('../lib/credit-packs.ts')
const qadsPricing = await import('../lib/qads/pricing.ts')
const { computeGeneratorCost } = qadsPricing
const { CALC_GOALS, DEFAULT_GOALS, cheapestPack, goalCalc, goalParts, photoCredits } = await import('../lib/quante-calc.ts')
const { schedule, stateAt, stillFrame } = await import('../lib/agency-batch.ts')
const { stripKind, stripSeats, FOUNDERS_STRIP } = await import('../lib/quante-strip.ts')
const { AGENT_TILES } = await import('../lib/qgent/swarm/tiles.ts')
const PAGES = Object.keys(T.PAGE_META)

test('every tool page has its title, its share picture, its questions and says them as FAQ data', () => {
  assert.deepEqual(PAGES.sort(), ['/ads', '/agencies', '/audit', '/edit', '/sandbox', '/studio'])
  for (const p of PAGES) {
    const m = T.PAGE_META[p]
    assert.ok(m.title.length <= 70 && m.description.length >= 80 && m.description.length <= 200, `${p}: ${m.description.length}`)
    const og = new URL(`public/home/${m.og}.jpg`, ROOT)
    assert.ok(existsSync(og) && statSync(og).size < 400_000, m.og)
    assert.ok(m.ogAlt)
    assert.ok(T.QUESTIONS[p].length >= 4, p)
    assert.ok(existsSync(new URL(`app/(home)/l/[lang]${p}/page.tsx`, ROOT)))
  }
})

test('the receipt: goals from the charging code, the free credits off, the cheapest pack that covers the rest', () => {
  const by = Object.fromEntries(CALC_GOALS.map((g) => [g.id, g.credits()]))
  assert.equal(by.store, config.CREDIT_COSTS.generate)
  assert.equal(by.review, config.CREDIT_COSTS.qgent_swarm)
  assert.equal(by.photos, photoCredits(8))
  assert.equal(by.final, computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: 5, videoQuality: 'final' }).totalCredits)
  const r = goalCalc(DEFAULT_GOALS)
  assert.equal(r.total, by.store + by.final)
  assert.equal(r.free, Math.min(r.total, config.CREDIT_COSTS.welcome_grant))
  assert.equal(r.need, r.total - r.free)
  assert.ok(r.pack.credits >= r.need)
  // no other single pack kind covers it for less
  for (const p of packs.CREDIT_PACKS) assert.ok(Math.ceil(r.need / packs.packStandardCredits(p)) * p.priceCents >= r.pack.priceCents)
  // a first store costs nothing: the welcome credits cover it
  assert.equal(goalCalc(['store']).pack, null)
  assert.deepEqual(goalCalc([]).lines, [])
  // every goal with a breakdown adds up to its line, so „5 s × 6 + preparation 3“ = 33 on the bill
  for (const g of CALC_GOALS) {
    const parts = goalParts(g.id)
    if (parts.length) assert.equal(parts.reduce((s, x) => s + x.credits, 0), g.credits(), g.id)
    for (const x of parts) if (x.kind === 'unit') assert.equal(x.credits, Math.ceil(x.count * x.each - 1e-9), g.id)
  }
  const fin = goalParts('final')
  assert.deepEqual(fin.map((x) => x.kind), ['unit', 'prep'])
  assert.equal(fin[0].each, qadsPricing.QADS_GENERATOR_CREDIT_COSTS.videoPerSecond)
  assert.equal(fin[1].credits, qadsPricing.QADS_GENERATOR_CREDIT_COSTS.strategyPerGeneration)
  assert.deepEqual(goalParts('store'), [])
  // the holiday bonus is a share of the base credits
  const p0 = packs.CREDIT_PACKS[0]
  assert.equal(cheapestPack(1, [p0], 20).credits, packs.packStandardCredits(p0) + Math.round(p0.credits * 0.2))
})

test('the price list holds every action that takes credits, once', () => {
  const rows = T.PRICE_LIST.flatMap((g) => g.rows.map(([what, price]) => `${what} | ${price}`))
  assert.equal(new Set(rows).size, rows.length)
  const cr = (n) => `${n} ${n === 1 ? 'credit' : 'credits'}`
  const C = config.CREDIT_COSTS
  for (const [what, n] of [['A whole store', C.generate], ['A change in the chat', C.iterate], ['Code of the store', C.export], ['Code with the admin', C.export_admin], ['Listing in the registry', C.agent_shop_listing], ['20 agents', C.qgent_swarm], ['Audit of the code', C.qgent_review], ['Making a change', C.qgent_apply], ['30-day ad plan', C.qads_plan]]) {
    assert.ok(rows.some((r) => r.startsWith(what) && r.endsWith(`| ${cr(n)}`)), what)
  }
  assert.match(read('app/(home)/_components/PriceList.tsx'), /PRICE_LIST/)
})

test('the batch street: numbers from the config, never more stores building than the real queue allows', () => {
  const n = config.AGENCY_BATCH_SIZE, k = config.AGENCY_BATCH_CONCURRENCY
  assert.deepEqual([T.N.batch, T.N.atOnce], [n, k])
  const plan = schedule(n, k)
  assert.equal(plan.length, n)
  const end = Math.max(...plan.map((p) => p.end))
  for (let t = 0; t <= end; t += 50) {
    const building = plan.filter((p) => stateAt(p, t) === 'building').length
    assert.ok(building <= k, `at ${t} ms ${building} build at once`)
  }
  assert.ok(plan.every((p) => stateAt(p, end) === 'done'))
  // the still frame shows every place busy and some done, some waiting
  const s = stillFrame(plan)
  const at = (st) => plan.filter((p) => stateAt(p, s) === st).length
  assert.equal(at('building'), k)
  assert.ok(at('done') > 0 && at('queued') > 0)
  assert.ok(T.SHOP_KINDS.length >= n, 'a shop for every brief')
  // plays only on screen, still with reduced motion
  const clock = read('app/(home)/_components/tools/useClock.ts')
  assert.match(clock, /prefers-reduced-motion: reduce/)
  assert.match(clock, /IntersectionObserver/)
  // the plan's promises are the app's own list
  const plan_ = read('lib/agency-plan.ts')
  for (const line of ['stores at once from one list', 'Store generations without credits', 'white-label', 'hosting for every store']) assert.ok(plan_.includes(line), line)
})

test('Audit: twenty agents on the page are the twenty that work', () => {
  assert.equal(AGENT_TILES.length, 20)
  assert.match(read('app/(home)/l/[lang]/audit/page.tsx'), /<Badges list=\{badges\(lang\)\}/)
  assert.match(read('app/(home)/l/[lang]/audit/page.tsx'), /AGENT_TILES/)
})

test('the strip over the app: the holiday offer, then founders in January; no discount, no countdown', () => {
  assert.equal(FOUNDERS_STRIP.startsAt, packs.CREDIT_PROMO.endsAt)
  assert.equal(stripKind(new Date('2026-12-21T12:00:00Z')), 'promo')
  assert.equal(stripKind(new Date('2026-12-31T22:59:59Z')), 'promo')
  assert.equal(stripKind(new Date('2026-12-31T23:00:00Z')), 'founders')
  assert.equal(stripKind(new Date('2027-01-20T09:00:00Z')), 'founders')
  assert.equal(stripKind(new Date('2027-01-31T23:00:00Z')), null)
  assert.equal(stripKind(new Date('2026-11-01T00:00:00Z')), null)
  // seats come from GET /api/founders; nothing shows when the program is not set up or full
  assert.deepEqual(stripSeats({ setUp: true, seats: 20, left: 17, full: false, perkMonths: 3 }), { seats: 20, left: 17, perkMonths: 3 })
  assert.equal(stripSeats({ setUp: false, seats: 20, left: 20, full: false }), null)
  assert.equal(stripSeats({ setUp: true, seats: 20, left: 0, full: true }), null)
  assert.equal(stripSeats({ setUp: true, seats: 20, left: 25 }), null)
  assert.equal(stripSeats(null), null)
  const bar = read('components/AnnouncementBanner.tsx')
  assert.match(bar, /fetch\('\/api\/founders'/)
  const words = bar.slice(bar.indexOf('const FOUNDER_WORDS'), bar.indexOf('export function AnnouncementBanner'))
  assert.doesNotMatch(words, /%|sleva|discount|Rabatt|скидк|\b20\b/i)
  for (const l of ['cs', 'en', 'de', 'ru']) assert.ok(words.includes(`  ${l}: {`), l)
  const founders = bar.slice(bar.indexOf("kind === 'founders' && seats ?"), bar.indexOf('Connect your own domain'))
  assert.doesNotMatch(founders, /PromoCountdown|percent/, 'no countdown, no discount')
})
