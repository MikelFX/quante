// The owner's third review of quantecode.com/ (2026-12-11, CLAUDE.md §13zm round 3): glass cut only on
// decisions, the self-repairing build as its own strip, three different stores, one module order, a
// goal picker instead of the long price list on phones, a phone hero with the field in the first screen.
// overview through /start, one header on the tool pages, the pricing calculator from the charging
// code, and the 20 Qgent agents as tiles + share image.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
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
const C = await import('../lib/quante-calc.ts')
const { CREDIT_COSTS, MAX_AUTO_FIX_ATTEMPTS } = await import('../lib/config.ts')
const { modules } = await import('../content/assetra/modules.ts')

const ORDER = ['qscan', 'generate', 'qdit', 'qgent', 'qads', 'qails']

test('one module order everywhere: Qscan → Generate → Qdit → Qgent → Qads → Qails', () => {
  assert.deepEqual(modules.map((m) => m.slug), ORDER)
  const ov = read('app/(site)/_components/quante/QuanteOverview.tsx')
  assert.ok(ov.includes('<QuanteJourney') && ov.includes('railLabel='))
  const j = read('app/(site)/_components/quante/QuanteJourney.tsx')
  assert.ok(j.includes('role="tablist"') && j.includes('role="tab"') && j.includes('qj-token'))
})

test('goal picker: e-shop + final 5 s video = 43, 12 free, the 60 pack is enough', () => {
  const r = C.goalCalc(['store', 'final'], { useFree: true, promoPercent: 20 })
  assert.equal(r.total, CREDIT_COSTS.generate + 33)
  assert.equal(r.total, 43)
  assert.equal(r.free, CREDIT_COSTS.welcome_grant)
  assert.equal(r.need, 31)
  assert.ok(r.pack && r.pack.credits >= r.need)
  assert.deepEqual(C.DEFAULT_GOALS, ['store', 'final'])
  const ui = read('app/(site)/_components/quante/PriceCalc.tsx')
  assert.ok(ui.includes('goalCalc') && ui.includes('data-picked'))
  assert.ok(!/\$\s?\d|\d+\s?USD|\d+\s?kreditů/.test(ui.replace(/\$\{[^}]*\}/g, '')))
  // On phones the full table waits behind one button.
  assert.ok(read('app/(site)/_components/quante/QuantePricing.tsx').includes('<PriceTableToggle'))
})

test('self-repairing build strip: right under the hero, facts from the code, quiet without motion', () => {
  const ov = read('app/(site)/_components/quante/QuanteOverview.tsx')
  const hero = ov.indexOf('<HeroPrompt'), br = ov.indexOf('<BuildRepair'), mod = ov.indexOf('id="moduly"')
  assert.ok(hero > 0 && br > hero && mod > br)
  assert.ok(ov.includes('fixes={MAX_AUTO_FIX_ATTEMPTS}'))
  assert.equal(CREDIT_COSTS.fix, 0, 'the copy says the repair is free')
  assert.ok(MAX_AUTO_FIX_ATTEMPTS >= 1)
  const css = read('app/(site)/site.css')
  assert.match(css, /prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.q-br/)
})

test('glass cut and green only where a decision is', () => {
  const css = read('packages/ui/styles/hrana.css')
  assert.match(css, /\.ad\.hr \.ad-q :is\(\.glass, ?\.btn, ?\.q-hp\):not\(\.nav\):not\(\.hr-edge\) \{/)
  const pr = read('app/(site)/_components/quante/QuantePricing.tsx')
  assert.equal((pr.match(/hr-edge/g) || []).length, 1, 'one pack keeps the cut')
  assert.ok(!read('app/globals.css').match(/\.q-cc-yes\s*\{[^}]*--q-acc/), 'cookie answer is neutral')
})

test('phone: wordmark in the bar, switches in the menu, field before the buttons', () => {
  const css = read('packages/ui/styles/hrana.css')
  assert.ok(css.includes('.nav.nav-tm .logo .wm') && css.includes('.menu .menu-tools'))
  assert.match(css, /\.q-hero \.q-hp \{ order: 3/)
  assert.match(css, /\.q-hero \.ctas \{ order: 4/)
  assert.ok(read('packages/ui/components/FloatingNav.tsx').includes('menu-tools'))
})

test('hero chips match the sample stores', () => {
  const hp = read('app/(site)/_components/quante/HeroPrompt.tsx')
  for (const chip of ['Keramika', 'Herní periferie', 'Parfémy']) assert.ok(hp.includes(`'${chip}'`), chip)
  assert.ok(!hp.includes('Přírodní kosmetika'))
})
