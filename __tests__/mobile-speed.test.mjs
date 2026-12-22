// Mobile speed (CLAUDE.md §13zp): Audit runs a Lighthouse mobile measurement on the merchant's store
// through PageSpeed Insights; the numbers are always measured, never typed.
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
    return nextResolve(specifier, context)
  },
})
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const S = await import('../lib/mobile-speed.ts')
const { speedFindings } = await import('../lib/qgent/swarm/speed.ts')
const { SWARM_AGENT_IDS } = await import('../lib/qgent/swarm/agents.ts')

const lhr = (score, lcp, cls, tbt) => ({
  lighthouseVersion: '12.8.2',
  categories: { performance: { score } },
  audits: {
    'largest-contentful-paint': { numericValue: lcp },
    'cumulative-layout-shift': { numericValue: cls },
    'total-blocking-time': { numericValue: tbt },
    'first-contentful-paint': { numericValue: 900 },
    'speed-index': { numericValue: 1300 },
  },
})

test('ratings follow Google’s thresholds', () => {
  assert.equal(S.rating('lcp', 2500), 'good')
  assert.equal(S.rating('lcp', 2501), 'needs')
  assert.equal(S.rating('lcp', 4001), 'poor')
  assert.equal(S.rating('cls', 0.1), 'good')
  assert.equal(S.rating('cls', 0.26), 'poor')
  assert.equal(S.rating('tbt', 201), 'needs')
  assert.equal(S.rating('score', 90), 'good')
  assert.equal(S.rating('score', 49), 'poor')
})

test('Lighthouse JSON → lab numbers; broken runs → null', () => {
  assert.deepEqual(S.labFromLighthouse(lhr(0.953, 2010.4, 0.0004, 224.6)), { score: 95, lcp: 2010, cls: 0, tbt: 225, fcp: 900, si: 1300 })
  assert.equal(S.labFromLighthouse({ ...lhr(0.9, 1, 0, 0), runtimeError: { code: 'NO_FCP' } }), null)
  assert.equal(S.labFromLighthouse({ categories: { performance: { score: null } }, audits: {} }), null)
  assert.equal(S.labFromLighthouse('x'), null)
})

test('PageSpeed answer → report with field data (CLS arrives × 100)', () => {
  const r = S.reportFromPsi({
    lighthouseResult: lhr(0.5, 4200, 0.3, 700),
    loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3100 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 12 }, INTERACTION_TO_NEXT_PAINT: { percentile: 240 } } },
  }, 'https://shop.example', '2026-12-11T10:00:00Z')
  assert.equal(r.lab.score, 50)
  assert.deepEqual(r.field, { lcp: 3100, cls: 0.12, inp: 240, scope: 'page' })
  const origin = S.reportFromPsi({ lighthouseResult: lhr(0.9, 1, 0, 0), loadingExperience: {}, originLoadingExperience: { metrics: { INTERACTION_TO_NEXT_PAINT: { percentile: 90 } } } }, 'u', 't')
  assert.equal(origin.field.scope, 'origin')
  assert.equal(S.reportFromPsi({ error: { code: 429 } }, 'u', 't'), null)
})

test('median of runs, metric by metric', () => {
  const runs = [[0.81, 2138, 0, 717], [0.97, 1999, 0, 172], [0.98, 2151, 0, 129], [0.98, 1990, 0, 132], [0.97, 1979, 0, 158]].map((a) => S.labFromLighthouse(lhr(...a)))
  const m = S.medianLab(runs)
  assert.equal(m.score, 97)
  assert.equal(m.lcp, 1999)
  assert.equal(m.tbt, 158)
  assert.equal(S.median([1, 2, 3, 4]), 2.5)
})

test('display in both languages', () => {
  assert.equal(S.seconds(2010, 'cs'), '2,0 s')
  assert.equal(S.seconds(2153, 'en'), '2.2 s')
  assert.equal(S.clsText(0, 'cs'), '0')
  assert.equal(S.clsText(0.043, 'cs'), '0,04')
})

test('a slow store gets Speed-agent findings; a fast one none', () => {
  assert.deepEqual(speedFindings(S.labFromLighthouse(lhr(0.97, 1800, 0.01, 90))), [])
  const f = speedFindings(S.labFromLighthouse(lhr(0.42, 5200, 0.18, 350)))
  assert.deepEqual(f.map((x) => [x.id, x.severity]), [['s-lcp', 'high'], ['s-cls', 'medium'], ['s-tbt', 'medium']])
  for (const x of f) { assert.ok(SWARM_AGENT_IDS.includes(x.agent)); assert.equal(x.source, 'check'); assert.equal(x.layer, null); assert.equal(x.after, '') }
  assert.deepEqual(speedFindings(S.labFromLighthouse(lhr(0.7, 2000, 0, 100))).map((x) => x.metric ?? x.id), ['s-score'])
})

test('Qgent: the report streams beside the agents, from one fixed Google host', () => {
  const route = read('app/api/qgent/swarm/route.ts')
  assert.match(route, /mobileReport\(home\.url/)
  assert.match(route, /t: 'speed'/)
  assert.match(route, /await speedDone/)
  const ps = read('lib/qgent/swarm/pagespeed.ts')
  assert.match(ps, /'https:\/\/www\.googleapis\.com\/pagespeedonline\/v5\/runPagespeed'/)
  assert.match(ps, /strategy: 'mobile'/)
  assert.match(ps, /PAGESPEED_API_KEY/)
  const client = read('app/qgent/QgentSwarmClient.tsx')
  assert.match(client, /ev\.t === 'speed'/)
  assert.match(client, /<MobileReport /)
})

test('styles: tokens only, no hex colours', () => {
  const css = read('app/qgent/qgent.css').split('Phone speed report')[1]
  assert.ok(css)
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i)
})
