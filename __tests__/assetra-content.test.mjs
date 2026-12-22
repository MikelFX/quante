// Website content rules (content/assetra/*): the tools named on the four-language pages are the tools
// of the English ones, and prices are read from the charging code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    // extensionless relative imports between .ts files (bundler resolution)
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const { assetraTools } = await import('../content/assetra/tools.ts')
const { TOOLS } = await import('../content/home.ts')
const { toolPricing, moduleCosts, kredity, usd } = await import('../content/assetra/tool-pricing.ts')
const { CREDIT_COSTS, HOSTING_ANNUAL_USD, AGENCY_MONTHLY_USD } = await import('../lib/config.ts')
const { CREDIT_PACKS } = await import('../lib/credit-packs.ts')

test('the Czech tool list is the English one: same tools, same order, same pages, no price typed', () => {
  assert.deepEqual(assetraTools.items.map((t) => [t.id, t.name, t.href]), TOOLS.map((t) => [t.id, t.name, t.page]))
  for (const t of assetraTools.items) assert.doesNotMatch(t.kind + t.text, /\d|kredit|zdarma/i, t.id)
})

test('prices come from the code that charges them', () => {
  assert.equal(toolPricing.packs.length, CREDIT_PACKS.length)
  CREDIT_PACKS.forEach((p, i) => {
    // Shown credits = base + the permanent bonus (owner 2026-12-05); the base stays visible too.
    assert.equal(toolPricing.packs[i].credits, p.credits + (p.bonusCredits ?? 0))
    assert.equal(toolPricing.packs[i].baseCredits, p.credits)
    assert.equal(toolPricing.packs[i].price, usd(p.priceCents))
  })
  assert.equal(toolPricing.welcomeCredits, CREDIT_COSTS.welcome_grant)
  assert.equal(toolPricing.hosting.annualUsd, HOSTING_ANNUAL_USD)
  assert.equal(toolPricing.agency.monthlyUsd, AGENCY_MONTHLY_USD)
  const gen = moduleCosts('studio').find((c) => c.label === 'Vygenerování e-shopu')
  assert.equal(gen.value, kredity(CREDIT_COSTS.generate))
})

test('Czech plural of kredit and USD formatting', () => {
  assert.equal(kredity(1), '1 kredit')
  assert.equal(kredity(3), '3 kredity')
  assert.equal(kredity(10), '10 kreditů')
  assert.equal(usd(999), '9,99')
  assert.equal(usd(6999), '69,99')
})
