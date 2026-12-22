// Plan results (2026-12-21): a concept is linked to the ads made from it, the store counts visits
// through each ad link (no cookie, no personal data), orders and an imported CSV report are summed
// per concept, groups under the threshold are "few data" (never winners), and the next round gets
// the measured results as data. Nothing here invents a number.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const M = await import('../lib/qads/plan/model.ts')
const R = await import('../lib/qads/plan/results.ts')
const C = await import('../lib/qads/plan/results-csv.ts')
const T = await import('../lib/store-template/attribution.ts')
const B = await import('../lib/store-template/build.ts')
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const gen = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`
const item = (n) => `${String(n).repeat(8)}-1111-4000-8000-000000000000`.replace(/^./, 'a')

const ad = (o) => ({ personaId: 'p1', product: 'Mug', kind: 'video', format: '9:16', style: 'ugc', angle: 'a', hook: 'h', scene: 's', primaryText: 'p', headline: 'hl', cta: 'Buy', script: '', inspiredBy: null, hookType: 'question', ...o })
const plan = {
  summary: '', voice: [], insights: [], calendar: [],
  personas: [{ id: 'p1', name: 'Gifter' }, { id: 'p2', name: 'Collector' }],
  ads: [ad({ hookType: 'question' }), ad({ hookType: 'demo', format: '4:5' }), ad({ hookType: 'gift', personaId: 'p2' }), ad({ hookType: 'proof' })],
}

// Concepts 0, 1, 2 made (one generation each, one version each); concept 3 not made.
const links = [0, 1, 2].map((i) => ({ adIndex: i, generationId: gen(i + 1) }))
const versions = [0, 1, 2].map((i) => ({ id: item(i + 1), generationId: gen(i + 1) }))
const ref = (i) => `${String(i + 1).repeat(8)}-a${String(i + 1).repeat(7)}`
const paid = (r, cents) => ({ ref: r, status: 'paid', payment_status: 'paid', payment_method: 'stripe', total_cents: cents, currency: 'CZK' })

test('refs are the ad-link refs of the plan’s own versions', () => {
  for (let i = 0; i < 3; i++) assert.match(ref(i), /^[0-9a-f]{8}-[0-9a-f]{8}$/)
})

test('conceptResults sums visits, orders, revenue and imported stats per concept, ignoring foreign refs', () => {
  const orders = [paid(ref(0), 50000), paid(ref(0), 30000), { ...paid(ref(1), 9900), payment_status: 'test_paid' }, paid('deadbeef-deadbeef', 77700)]
  const clicks = { [ref(0)]: 40, [ref(1)]: 35, [ref(2)]: 4, 'deadbeef-deadbeef': 999 }
  const stats = [{ ref: ref(0), source: 'meta', impressions: 5000, clicks: 52, spendCents: 40000, currency: 'CZK' }]
  const res = R.conceptResults(plan, links, versions, orders, clicks, stats)
  assert.equal(res.length, 4)
  assert.deepEqual([res[0].made, res[0].versions, res[0].visits, res[0].orders], [1, 1, 40, 2])
  assert.equal(res[0].revenue[0].cents, 80000)
  assert.equal(res[0].spend[0].cents, 40000)
  assert.equal(res[0].impressions, 5000)
  assert.equal(res[1].orders, 0, 'a sandbox order never counts')
  assert.equal(res[3].made, 0)
  assert.equal(res.reduce((s, r) => s + r.visits, 0), 79, 'a ref outside the plan is ignored')
})

test('evaluate: under the threshold nothing wins or loses; above it the best seller wins', () => {
  const orders = [paid(ref(0), 50000)]
  const clicks = { [ref(0)]: 40, [ref(1)]: 35, [ref(2)]: 4 }
  const res = R.conceptResults(plan, links, versions, orders, clicks, [])
  const ev = R.evaluate(plan, res, { minVisits: 30 })
  assert.deepEqual(ev.winners, [0])
  assert.deepEqual(ev.losers, [1])
  const hook = ev.dimensions.find((d) => d.id === 'hookType')
  const s = Object.fromEntries(hook.groups.map((g) => [g.key, g.status]))
  assert.deepEqual(s, { question: 'win', demo: 'lose', gift: 'few' })
  assert.equal(hook.groups.find((g) => g.key === 'question').per100, 125000)
  assert.ok(ev.lessons.some((l) => l.includes('too few visits')))

  const strict = R.evaluate(plan, res, { minVisits: 100 })
  assert.deepEqual(strict.winners, [])
  assert.equal(strict.enough, false)
  assert.ok(strict.lessons[0].startsWith('Not enough data'))
  assert.equal(R.evaluate(plan, res, { minVisits: 1 }).minVisits, R.MIN_VISITS_RANGE[0], 'threshold is clamped')
})

test('evaluate says honestly when nothing was made or nobody came', () => {
  const none = R.evaluate(plan, R.conceptResults(plan, [], [], [], {}, []))
  assert.equal(none.totals.made, 0)
  assert.match(none.lessons[0], /No ad from this plan has been made yet/)
  const quiet = R.evaluate(plan, R.conceptResults(plan, links, versions, [], {}, []))
  assert.match(quiet.lessons[0], /no visit has come/)
  assert.equal(quiet.enough, false)
})

test('winnerAdCount follows the explore share and is 0 without winners', () => {
  assert.equal(R.winnerAdCount(8, 30, { winners: [0] }), 6)
  assert.equal(R.winnerAdCount(8, 0, { winners: [0] }), 8)
  assert.equal(R.winnerAdCount(8, 90, { winners: [0] }), 3, 'explore is capped at 60 %')
  assert.equal(R.winnerAdCount(8, 30, { winners: [] }), 0)
})

test('resultsPromptBlock carries the measured round as data, with the winner count', () => {
  const res = R.conceptResults(plan, links, versions, [paid(ref(0), 50000)], { [ref(0)]: 40 }, [])
  const ev = R.evaluate(plan, res)
  const block = R.resultsPromptBlock(plan, res, ev, { winnerAds: 5, adCount: 8 })
  assert.match(block, /RESULTS OF THE LAST ROUND/)
  assert.match(block, /WINNER ADS: 5 of 8/)
})

test('CSV: a Meta export matches rows by the ad link tag and skips totals', () => {
  const csv = [
    'Ad name,Impressions,Link clicks,Amount spent (CZK),Website URL',
    `Mlha video,"12,345",210,"1 234,50",https://shop.example/products/mlha?utm_id=${ref(0)}&utm_source=facebook`,
    'Other ad,500,3,40,https://shop.example/',
    'Total,12845,213,1274.5,',
  ].join('\n')
  const r = C.parseReport(csv, 'EUR')
  assert.equal(r.error ?? null, null)
  assert.equal(r.source, 'meta')
  assert.equal(r.rows.length, 2)
  assert.equal(r.rows[0].ref, ref(0))
  assert.equal(r.rows[0].impressions, 12345)
  assert.equal(r.rows[0].spendCents, 123450)
  assert.equal(r.rows[0].currency, 'CZK', 'currency from the header beats the fallback')
  assert.equal(r.rows[1].ref, null)
  const sum = C.sumByRef(C.assignRef(r.rows, 1, ref(1)))
  assert.deepEqual(sum.map((s) => s.ref).sort(), [ref(0), ref(1)].sort())
})

test('CSV: a Sklik export with a title line and semicolons parses; numbers in both notations', () => {
  const csv = ['Statistiky reklam 1. 12. – 20. 12. 2026', 'Název;Zobrazení;Prokliky;Cena (Kč)', 'Hrnky;1 200;45;"321,90"'].join('\n')
  const r = C.parseReport(csv, 'CZK')
  assert.equal(r.rows.length, 1)
  assert.equal(r.rows[0].clicks, 45)
  assert.equal(r.rows[0].spendCents, 32190)
  assert.equal(C.parseNumber('1,234.56'), 1234.56)
  assert.equal(C.parseNumber('1.234,56'), 1234.56)
  assert.ok(C.parseReport('just,some\nwords,here', 'CZK').error, 'a file without the needed columns is refused')
})

test('normalizePlan keeps the next round honest: origin, fromAd and hook type are re-checked', () => {
  const raw = {
    summary: 's', voice: [], insights: [], calendar: [],
    personas: [{ id: 'a', name: 'A', age: '', summary: '', pains: [], desires: [], objections: [], hooks: [], traits: {} }],
    ads: [
      { ...ad({ personaId: 'a' }), hookType: 'question', origin: 'winner', fromAd: 0 },
      { ...ad({ personaId: 'a' }), hookType: 'made-up', origin: 'winner', fromAd: 42 },
      { ...ad({ personaId: 'a' }), hookType: 'demo', origin: 'explore', fromAd: 0 },
    ],
  }
  const input = { adCount: 3, days: 7, channels: ['tiktok'] }
  const p = M.normalizePlan(raw, { input, productNames: ['Mug'], competitorAdIds: [], previous: { planId: 'x', round: 1, adCount: 4 } })
  assert.equal(p.round, 2)
  assert.equal(p.ads[0].origin, 'winner')
  assert.equal(p.ads[0].fromAd, 0)
  assert.equal(p.ads[1].hookType, 'other')
  assert.notEqual(p.ads[1].fromAd, 42, 'an ad index outside the last round is dropped')
  assert.equal(p.ads[2].fromAd ?? null, null, 'a new idea builds on nothing')
  const first = M.normalizePlan(raw, { input, productNames: ['Mug'], competitorAdIds: [] })
  assert.ok(first.ads.every((a) => a.origin === 'new' || a.origin === undefined))
})

test('drafts made from a concept carry it, so the generation can be linked', () => {
  const concept = { planId: '00000000-0000-4000-8000-000000000000', index: 2 }
  assert.ok(M.PlanConceptSchema.safeParse(concept).success)
  assert.ok(!M.PlanConceptSchema.safeParse({ planId: 'x', index: -1 }).success)
  for (const f of ['app/api/qads/generate/route.ts', 'app/api/qads/tiktoker/route.ts']) {
    const s = read(f)
    assert.match(s, /linkGenerationToConcept\(/, f)
    assert.match(s, /PlanConceptSchema/, f)
  }
})

test('the store counts ad-link visits through its own locked route, no cookie, no consent needed', () => {
  const files = T.AD_VISIT_FILES
  const route = files['app/api/ad-click/route.ts']
  assert.ok(route)
  assert.match(route, /\/api\/store\/ad-click/)
  assert.match(route, /status: 204|204/)
  assert.doesNotMatch(route, /cookies\(|set-cookie/i)
  assert.ok([...B.PLATFORM_LOCKED_FILES].includes('app/api/ad-click/route.ts'))
  assert.ok(B.SCAFFOLD_VERSION >= 12)
  const inst = T.ATTRIBUTION_FILES['instrumentation-client.ts']
  assert.match(inst, /\/api\/ad-click/)
  // white-label: the store's files never name the platform
  assert.doesNotMatch(inst, /quante/i)
})

test('the platform route needs the store key and only counts a valid ref', () => {
  const s = read('app/api/store/ad-click/route.ts')
  assert.match(s, /resolveStoreKeyProject/)
  assert.match(s, /rateLimit/)
  assert.match(s, /recordAdVisit/)
  const sql = read('supabase/migration-qads-plan-results.sql')
  for (const t of ['qads_plan_ads', 'qads_ad_clicks', 'qads_ad_stats', 'qads_ad_click_add']) assert.match(sql, new RegExp(t))
  assert.match(sql, /enable row level security/i)
})

test('results UI: panel styles are tokens only and copy names no ad product brand', () => {
  const ui = read('app/qads/QadsPlanResults.tsx')
  assert.doesNotMatch(ui, /['"]#[0-9a-f]{3,8}['"]/i)
  assert.doesNotMatch(ui, /\bQads\b/, 'rename-friendly copy')
  const css = read('app/qads/qads-panels.css')
  const block = css.slice(css.indexOf('/* Plan, the results'))
  assert.ok(block.length > 100)
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i)
  for (const line of block.split('\n').filter((l) => l.trim().startsWith('.'))) assert.match(line.trim(), /^\.qz /, line)
  assert.ok(existsSync(new URL('../app/api/qads/plan/[id]/results/route.ts', import.meta.url)))
})
