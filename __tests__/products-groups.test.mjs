// Products in two groups on assetradigital.agency (owner 2026-12-18: „Produkty rozdělit na ‚Hotové‘ a
// ‚Ve vývoji‘ … je jasné, co si klient může vyzkoušet hned“). The group comes only from each product's
// `status`; the homepage showcase and /produkty list live products first, then those in development.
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
const { products, productGroup, groupProducts, productGroups } = await import('../content/assetra/products.ts')
const { kapsa } = await import('../content/assetra/kapsa.ts')

test('the group is the status: live = Hotové, anything else = Ve vývoji', () => {
  for (const p of products) assert.equal(productGroup(p), p.status === 'live' ? 'live' : 'dev', p.slug)
  assert.equal(productGroup(products.find((p) => p.slug === 'kapsa')), kapsa.status === 'live' ? 'live' : 'dev')
  assert.equal(productGroup(products.find((p) => p.slug === 'qails')), 'dev')
  // El. Sklad and DocThink show sample data but run for real: they are ready to try
  for (const slug of ['el-sklad', 'docthink', 'branka', 'quantecode', 'qgent', 'qads']) {
    assert.equal(productGroup(products.find((p) => p.slug === slug)), 'live', slug)
  }
  assert.equal(productGroups.live.title, 'Hotové')
  assert.equal(productGroups.dev.title, 'Ve vývoji')
})

test('groupProducts: live first, order inside a group kept, empty groups left out, nothing lost', () => {
  const g = groupProducts(products)
  assert.equal(g[0].group, 'live')
  assert.deepEqual(g.flatMap((x) => x.items).length, products.length)
  assert.deepEqual(g[0].items.map((p) => p.slug), products.filter((p) => p.status === 'live').map((p) => p.slug))
  assert.deepEqual(groupProducts([{ status: 'live' }]).map((x) => x.group), ['live'])
})

test('homepage showcase and /produkty render the groups from the data, links and „Chci podobné“ stay', () => {
  const home = read('app/(site)/_components/ai/sections.tsx')
  assert.match(home, /groupProducts\(showcase\.map/)
  assert.match(home, /productBySlug\(s\.slug\)!\.status/, 'status from products.ts, never typed in the component')
  assert.doesNotMatch(home, /status:\s*'(live|dev)'/)
  assert.match(home, /id="ve-vyvoji"/)
  assert.match(home, /SimilarCta/)
  for (const id of ['quante', 'qgent', 'qads', 'kapsa', 'el-sklad', 'docthink', 'branka']) assert.match(home, new RegExp(`id: '${id}'`))
  const index = read('app/(site)/_components/products/sections.tsx')
  assert.match(index, /groupProducts\(L\(products\)\)/)
  assert.match(index, /href=\{p\.path\}/)
})

test('the group words are translated (en, de, ru)', () => {
  const rows = read('content/assetra/i18n/content.ts')
  for (const cs of [productGroups.live.title, productGroups.live.note, productGroups.dev.title, productGroups.dev.note]) {
    assert.ok(rows.includes(`["${cs}",`), cs)
  }
})

test('the dev chips are dashed and quieter; the names strip under the hero is untouched', () => {
  const css = read('app/(site)/site.css')
  assert.match(css, /\.ad \.pr-jump-dev a\{border-style:dashed/)
  assert.doesNotMatch(read('app/(site)/_components/ai/ProductNames.tsx'), /productGroup/)
})

test('group classes never use the bare `.dev` class (assetra.css sizes `.ad .dev` as a device frame)', () => {
  for (const f of ['app/(site)/_components/ai/sections.tsx', 'app/(site)/_components/products/sections.tsx']) {
    assert.doesNotMatch(read(f), /group === 'dev' && 'dev'/, f)
  }
})
