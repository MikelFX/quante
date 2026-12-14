// The Quante Terms and the pricing say the same thing (owner 2026-12-14: „Sladit Terms s ceníkem“):
// the Terms print the pricing's own table (quantePriceTable) and packs, in USD as Stripe charges,
// with no VAT claim (VAT status undecided, CLAUDE.md §13d), and the table lists every action that
// debits credits.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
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
const { CREDIT_COSTS, AGENCY_MONTHLY_USD, HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD } = await import('../lib/config.ts')
const { CREDIT_PACKS } = await import('../lib/credit-packs.ts')
const { QADS_EDIT_CREDITS, QADS_GENERATOR_CREDIT_COSTS: QADS } = await import('../lib/qads/pricing.ts')
const { QADS_VOICE_CREDITS } = await import('../lib/qads/voice/model.ts')
const P = await import('../content/assetra/quante-pricing.ts')

const terms = read('app/(marketing)/terms/page.tsx')
const refund = read('app/(marketing)/refund/page.tsx')
const flat = (locale) => P.quantePriceTable(locale).flatMap((g) => g.rows.map((r) => `${r.label}: ${r.value}`))

// Which row of the table carries each CREDIT_COSTS key (en label).
const ROW = {
  generate: /^Generating a store: /,
  iterate: /^A change in the chat: /,
  section: /^Older section-based stores: /,
  custom_component: /^Older section-based stores: /,
  export: /^Code download as a ZIP: /,
  export_admin: /^Code download with the admin panel: /,
  qgent_review: /^Code review of a store in the Studio: /,
  qgent_apply: /^Making a confirmed change: /,
  qgent_swarm: /^Store review by 20 agents: /,
  qads_plan: /^Ad plan \(Qads Plan\): /,
  agent_shop_listing: /^Listing a store in the registry for AI agents: /,
}
// Not a price for an action: the free grant, free by design, or not charged anywhere.
const NOT_CHARGED = ['welcome_grant', 'deploy', 'fix', 'vision']

test('every credit cost that is charged has its row with its own number', () => {
  const rows = flat('en')
  for (const [key, value] of Object.entries(CREDIT_COSTS)) {
    if (NOT_CHARGED.includes(key)) continue
    const re = ROW[key]
    assert.ok(re, `CREDIT_COSTS.${key} has no row in quantePriceTable — add it (the Terms print that table)`)
    const row = rows.find((r) => re.test(r))
    assert.ok(row, `no row for ${key}`)
    assert.match(row, new RegExp(`\\b${value} credits?\\b`), `${key} row says ${row}, expected ${value}`)
  }
})

test('the keys called not charged really are free or unused', () => {
  assert.equal(CREDIT_COSTS.deploy, 0)
  assert.equal(CREDIT_COSTS.fix, 0)
  const walk = (dir) => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : []
  })
  const files = [...walk(new URL('app', ROOT).pathname), ...walk(new URL('lib', ROOT).pathname)]
  assert.ok(!files.some((f) => /CREDIT_COSTS\.vision/.test(readFileSync(f, 'utf8'))), 'CREDIT_COSTS.vision is charged now — give it a row')
})

test('Qads, voice, edits, hosting and Agency are in the table', () => {
  const rows = flat('en').join('\n')
  assert.match(rows, new RegExp(`Voice-over with captions: ${QADS_VOICE_CREDITS} credits`))
  assert.match(rows, new RegExp(`Photo: ${QADS.imagePerVariant} credit`))
  assert.match(rows, new RegExp(`draft \\(480p\\) ${QADS_EDIT_CREDITS.aiVideoDraftPerSecond} credits a second, 1080p final ${QADS_EDIT_CREDITS.aiVideoFinalPerSecond} credits a second`))
  assert.match(rows, new RegExp(`Store hosting: ${HOSTING_MONTHLY_USD} USD a month or ${HOSTING_ANNUAL_USD} USD a year`))
  assert.match(rows, new RegExp(`Agency: ${AGENCY_MONTHLY_USD} USD a month or ${(AGENCY_MONTHLY_USD * 10).toLocaleString('en-US')} USD a year`))
})

test('Czech and English tables have the same shape', () => {
  const cs = P.quantePriceTable('cs'), en = P.quantePriceTable('en')
  assert.deepEqual(cs.map((g) => [g.slug, g.rows.length]), en.map((g) => [g.slug, g.rows.length]))
})

test('the Terms print the pricing data, in USD, with no VAT claim and no typed price', () => {
  assert.match(terms, /quantePriceTable\(lang\)/)
  assert.match(terms, /quantePricing(En)?\b/)
  assert.match(terms, /CREDIT_COSTS\.welcome_grant/)
  assert.doesNotMatch(terms, /\bEUR\b|in euros?\b/i)
  assert.match(terms, /US dollars \(USD\)/)
  assert.match(terms, /amerických dolarech \(USD\)/)
  assert.doesNotMatch(terms, /include[sd]? (applicable )?VAT|včetně DPH|vč\. DPH|plátce DPH|VAT payer/i)
  // No price or credit count typed into the copy.
  assert.doesNotMatch(terms, /[>\s]\d+ (credits?|kredit\w*)\b/)
  assert.doesNotMatch(terms, /\$\d/)
  // The EU ODR platform closed on 20 July 2025 (CLAUDE.md §13zh).
  assert.doesNotMatch(terms, /consumers\/odr/)
  assert.match(terms, /Gorazdova 1969\/24/)
  // Czech + English, the remembered language first.
  assert.match(terms, /pickLang\(/)
  assert.match(terms, /Obchodní podmínky/)
})

test('every pack is listed with its USD price', () => {
  assert.equal(P.quantePricingEn.packs.length, CREDIT_PACKS.length)
  for (const p of P.quantePricingEn.packs) assert.match(p.price, /^\d+\.\d\d$/)
})

test('the refund policy reads the welcome grant from the config', () => {
  assert.match(refund, /CREDIT_COSTS\.welcome_grant/)
  assert.doesNotMatch(refund, /The \d+ credits granted/)
})
