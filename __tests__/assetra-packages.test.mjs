// Homepage „Orientační ceny“ (owner 2026-12-11): indicative AI packages with a price „od“ and a time to
// a prototype. Prices are data in content/assetra/ai.ts only; no VAT or company wording; the card's
// button picks a real need in the lead form; the assistant and the agent page say the same.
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
const { aiPackages } = await import('../content/assetra/ai.ts')
const { LEAD_NEEDS } = await import('../lib/assetra/lead.ts')
const { nav } = await import('../content/assetra/site.ts')

test('two or three packages, each with a price „od“ and a time to a prototype', () => {
  const items = aiPackages.items
  assert.ok(items.length >= 2 && items.length <= 3)
  assert.equal(new Set(items.map((p) => p.id)).size, items.length)
  let last = 0
  for (const p of items) {
    assert.match(p.from, /^\d{1,3}( \d{3})*$/, `${p.id}: price in Czech grouping, digits only`)
    const n = Number(p.from.replace(/ /g, ''))
    assert.ok(n > last, 'packages go from the smallest to the largest')
    last = n
    assert.match(p.prototype, /^do \d+ (dní|týdnů|týdne)$/, p.id)
    assert.ok(p.includes.length >= 3, p.id)
    assert.ok(LEAD_NEEDS.includes(p.need), `${p.id}: need must be a lead-form chip`)
  }
  assert.equal(items.filter((p) => p.hot).length, 1, 'exactly one highlighted package')
})

test('no VAT, company or invented-promise wording (VAT undecided, no company yet)', () => {
  const text = JSON.stringify(aiPackages)
  assert.doesNotMatch(text, /DPH|VAT|s\.r\.o\.|IČO|DIČ/i)
  assert.match(aiPackages.fine, /orientační/i)
  assert.match(aiPackages.fine, /konzultac/i)
})

test('the homepage renders the section right after the services, and the nav links to it', () => {
  const page = read('app/(site)/(web)/l/[lang]/custom/page.tsx')
  assert.ok(page.indexOf('<AiServices />') < page.indexOf('<AiPackages />'))
  assert.ok(page.indexOf('<AiPackages />') < page.indexOf('<AiAudience />'))
  const sections = read('app/(site)/_components/ai/sections.tsx')
  assert.match(sections, /id="ceny"/)
  assert.ok(nav.some((n) => n.id === 'ceny'))
  assert.doesNotMatch(sections.slice(sections.indexOf('function AiPackages'), sections.indexOf('function AiAudience')), /\d{2} \d{3}/, 'no price typed into markup')
})

test('the card button only fills the lead form (need + first line), never overwrites a message', () => {
  const form = read('app/(site)/_components/home/LeadForm.tsx')
  assert.match(form, /PICK_NEED_EVENT/)
  assert.match(form, /setZprava\(\(z\) => \(z\.trim\(\) \? z : p\.zprava\)\)/)
  assert.doesNotMatch(read('app/(site)/_components/ai/PackageCta.tsx'), /fetch\(/)
})

test('the assistant knowledge and the agent page carry the same packages', () => {
  const k = JSON.parse(read('content/qgent-knowledge.json'))
  const pricing = k.ai?.pricing ?? k.knowledge?.ai?.pricing
  assert.ok(Array.isArray(pricing), 'qgent knowledge has the packages (rerun npm run qgent:knowledge)')
  assert.deepEqual(pricing.map((p) => p.package), aiPackages.items.map((p) => p.name))
  for (const p of aiPackages.items) assert.ok(pricing.some((x) => x.priceFrom.includes(p.from)))
  assert.match(read('lib/agents/pages.ts'), /k\.ai\.pricing\.map/)
})

test('package styles stay under .ad and use tokens only', () => {
  const css = read('app/(site)/site.css').split('\n').filter((l) => l.includes('.ai-pk'))
  assert.ok(css.length > 3)
  for (const l of css) {
    for (const [, sels] of l.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      for (const sel of sels.replace(/^\s*@media[^{]*$/, '').split(',')) if (sel.trim()) assert.match(sel.trim(), /^\.ad /, sel)
    }
    assert.doesNotMatch(l, /#[0-9a-f]{3,6}\b/i, 'no hex colours')
  }
})
