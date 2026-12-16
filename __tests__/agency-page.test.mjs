// Agency apart from the credit pricing (owner 2026-12-16): the overview's pricing ends with one
// quiet line „Pro agentury →“; the Agency plan (what it includes, monthly + yearly price, who it is
// for, the calculator, the same order button) has its own page, /quante/pro-agentury and
// /en/for-agencies. Prices only from lib/config.ts; the unapproved middle tier is not on the site.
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
const { AGENCY_PAGE, otherLocalePath } = await import('../content/assetra/modules.ts')
const { agencyFeatures, quantePriceTable } = await import('../content/assetra/quante-pricing.ts')
const { AGENCY_FEATURES } = await import('../lib/agency-plan.ts')
const { agentPageId } = await import('../lib/agents/page-ids.ts')
const { isQuantePath, pageLang } = await import('../lib/domains.ts')

test('the page exists in both languages, on Quante paths, with hreflang pairs', () => {
  assert.deepEqual(AGENCY_PAGE, { cs: '/quante/pro-agentury', en: '/en/for-agencies' })
  for (const f of ['app/(site)/(quante)/quante/pro-agentury/page.tsx', 'app/(site)/(quante)/en/for-agencies/page.tsx']) {
    assert.ok(existsSync(new URL(f, ROOT)), f)
    assert.match(read(f), /alternate: \{ cs: AGENCY_PAGE\.cs, en: AGENCY_PAGE\.en \}/)
  }
  assert.ok(isQuantePath(AGENCY_PAGE.cs) && isQuantePath(AGENCY_PAGE.en))
  assert.equal(pageLang(AGENCY_PAGE.cs), 'cs')
  assert.equal(pageLang(AGENCY_PAGE.en), 'en')
  assert.equal(otherLocalePath(AGENCY_PAGE.cs, 'cs'), AGENCY_PAGE.en)
  assert.equal(otherLocalePath(AGENCY_PAGE.en + '/', 'en'), AGENCY_PAGE.cs)
  assert.equal(otherLocalePath('/quante/qads', 'cs'), '/en/qads')
})

test('the credit pricing has no Agency block, calculator or Agency table row — only the line to the page', () => {
  const pricing = read('app/(site)/_components/quante/QuantePricing.tsx')
  assert.doesNotMatch(pricing, /AgencyCalc|AgencyCta|pz-agency glass|agencyYear/)
  assert.match(pricing, /className="pz-agency-line"[\s\S]*agencyHref\(locale\)/)
  assert.match(pricing, /quantePriceTable\(locale, \{ agency: false \}\)/)
  for (const l of ['cs', 'en']) {
    assert.ok(!quantePriceTable(l, { agency: false }).some((g) => g.rows.some((r) => r.label === 'Agency')), l)
    // the Terms keep printing the whole table (PR #98)
    assert.ok(quantePriceTable(l).some((g) => g.rows.some((r) => r.label === 'Agency')), l)
  }
  assert.match(read('app/(marketing)/terms/page.tsx'), /quantePriceTable\(lang\)/)
})

test('the page: what Agency includes = the app list, prices from config, the same order button, no middle tier', () => {
  const page = read('app/(site)/_components/quante/AgencyPage.tsx')
  for (const l of ['cs', 'en']) assert.equal(agencyFeatures(l).length, AGENCY_FEATURES.filter((f) => !f.soon).length, l)
  assert.match(page, /href=\{quanteApp\.agency\}/)
  assert.match(page, /<AgencyCalc locale=\{locale\} \/>/)
  assert.match(page, /o\.agencyAnnualUsd/)
  assert.doesNotMatch(page, /\b699\b|6[\s.,]?990|\b149\b|\b299\b/)
  assert.doesNotMatch(read('content/assetra/quante-pricing.ts'), /\b149\b|\b299\b|Studio měsíčně|tier: 'pro'/)
})

test('menu, footer, sitemap and the agent pages know the page', () => {
  assert.match(read('app/(site)/_components/quante/QuanteHeader.tsx'), /agencyHref\(locale\), label: t\.navAgency/)
  assert.match(read('app/(site)/_components/quante/QuanteFooter.tsx'), /agencyHref\(locale\)/)
  const sm = read('app/sitemap.ts')
  assert.match(sm, /AGENCY_PAGE\.cs/)
  assert.match(sm, /AGENCY_PAGE\.en/)
  assert.equal(agentPageId(AGENCY_PAGE.cs, 'app'), 'agency')
  assert.equal(agentPageId(AGENCY_PAGE.en + '.md', 'app'), 'agency')
  assert.equal(agentPageId(AGENCY_PAGE.cs, 'site'), null)
  assert.match(read('lib/agents/discovery.ts'), /by\('agency'\)/)
})

test('the line and the page stay neutral: tokens only, no accent paint', () => {
  const css = read('app/(site)/site.css')
  const block = css.slice(css.indexOf('.ad .pz-agency-line{'))
  assert.ok(block.length > 100)
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgba?\(/i)
  assert.doesNotMatch(block, /--acc\b|--go\b/)
})
