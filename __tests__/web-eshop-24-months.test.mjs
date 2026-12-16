// /web-eshop pricing (owner 2026-12-16): the whole minimum term in Kč (23 760 / 59 760), what happens after
// 24 months, ending early and buying out the code — in plain words that say what the terms' „Paušál“
// article says, computed from content/assetra/site.ts, in all four languages.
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
const { pricing, subscriptionTotal } = await import('../content/assetra/site.ts')
const { terms } = await import('../content/assetra/legal.ts')
const { ROWS_CLIENT } = await import('../content/assetra/i18n/client-rows.ts')

test('the total of the minimum term is monthly × months', () => {
  assert.equal(pricing.subscription.minMonths, 24)
  const totals = pricing.subscription.plans.map((p) => subscriptionTotal(p.monthly))
  assert.deepEqual(totals, ['23 760', '59 760'])
  assert.equal(subscriptionTotal('1 000', 3), '3 000')
})

test('the pricing shows the total and the three rules, never a typed number', () => {
  const src = read('app/(site)/_components/home/Pricing.tsx')
  assert.match(src, /subscriptionTotal\(p\.monthly, sub\.minMonths\)/)
  for (const k of ['Po {n} měsících', 'Dřívější ukončení', 'Odkup kódu']) assert.ok(src.includes(k), k)
  assert.doesNotMatch(src, /23 760|59 760|14 900|49 900/)
  assert.match(src, /href="\/obchodni-podminky#pausal"/)
})

test('the rules match the terms', () => {
  const s = terms.sections.find((x) => x.id === 'pausal')
  assert.ok(s, 'the Paušál article carries the anchor')
  const text = s.ol.join(' ')
  assert.match(text, /výpovědní dobou 1 měsíc/)
  assert.match(text, /nejvýše však rozdíl mezi jednorázovou cenou díla/)
  assert.match(read('content/assetra/legal.ts'), /nejpozději do 30 dní/)
  assert.match(read('app/(site)/(web)/LegalDoc.tsx'), /id=\{d0\.sections\[i\]\?\.id\}/)
})

test('every new sentence has en, de and ru', () => {
  const src = read('app/(site)/_components/home/Pricing.tsx')
  const keys = [...src.matchAll(/\bt[f]?\('([^']+)'/g)].map((m) => m[1])
  const byCs = new Map(ROWS_CLIENT.map((r) => [r[0], r]))
  for (const k of keys) {
    const row = byCs.get(k)
    assert.ok(row, `missing row: ${k}`)
    assert.equal(row.length, 4)
    const marks = (x) => [...x.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join()
    for (const x of row.slice(1)) assert.equal(marks(x), marks(k), `markers differ: ${k}`)
  }
})

test('the assistant and the agent page carry the totals', () => {
  assert.match(read('content/assetra/qgent.ts'), /totalForMinimumCzk: subscriptionTotal/)
  assert.match(read('lib/agents/pages.ts'), /celkem \$\{pl\.totalForMinimumCzk\} Kč/)
})
