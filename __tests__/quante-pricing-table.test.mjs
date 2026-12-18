// One table of the credit packs with ≈ stores, hosting beside it, and a short FAQ (owner
// 2026-12-18: „Ceny do jedné přehledné tabulky“, „Krátké FAQ“). Numbers come from the charging
// code; every answer says only what the code and the Terms do; FAQ is also FAQPage JSON-LD.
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
const config = await import('../lib/config.ts')
const packs = await import('../lib/credit-packs.ts')
const { quantePricing } = await import('../content/assetra/quante-pricing.ts')
const { quanteFaq, faqJsonLd } = await import('../content/assetra/quante-faq.ts')

test('≈ stores per pack = its credits / the generation cost, with and without the offer', () => {
  for (const p of quantePricing.packs) {
    const pack = packs.CREDIT_PACKS.find((x) => x.id === p.id)
    assert.equal(p.stores, Math.floor(packs.packStandardCredits(pack) / config.CREDIT_COSTS.generate))
    assert.equal(p.promoStores, Math.floor((p.standard + p.promoBonus) / config.CREDIT_COSTS.generate))
  }
  // Today: 60 / 190 / 650 credits in the offer = 6 / 19 / 65 stores.
  assert.deepEqual(quantePricing.packs.map((p) => p.promoStores), quantePricing.packs.map((p) => Math.floor(p.promoTotal / 10)))
})

test('the pricing is one real table, prices as plain text, hosting beside it', () => {
  const ui = read('app/(site)/_components/quante/QuantePricing.tsx')
  assert.match(ui, /<table>[\s\S]*<thead>[\s\S]*<tbody>/)
  assert.doesNotMatch(ui, /SlotNumber/, 'no rolling digits read as 0123456789')
  assert.doesNotMatch(ui, /className="plans"|pz-plan/, 'the three cards are gone')
  assert.match(ui, /pack\.promoStores/)
  assert.match(ui, /className="pzt-host glass"/)
  assert.match(ui, /data-pack-tag/)
  assert.match(read('app/(site)/_components/quante/PriceCalc.tsx'), /\[data-pack-tag\]/)
  const copy = read('app/(site)/_components/quante/pricing-copy.ts')
  assert.ok(!/\d+\s?USD|\$\s?\d/.test(copy.replace(/\$\{[^}]*\}/g, '')), 'no price typed into the words')
})

test('FAQ: four languages, same ids, numbers from config, JSON-LD from the same data', () => {
  const ids = quanteFaq('cs').map((f) => f.id)
  assert.ok(ids.length >= 5 && ids.length <= 7)
  for (const l of ['en', 'de', 'ru']) assert.deepEqual(quanteFaq(l).map((f) => f.id), ids, l)
  for (const need of ['faq-kredity', 'faq-hosting', 'faq-domena', 'faq-zip']) assert.ok(ids.includes(need), need)
  const cs = Object.fromEntries(quanteFaq('cs').map((f) => [f.id, f.a]))
  assert.match(cs['faq-zip'], new RegExp(`${config.CREDIT_COSTS.export} kreditů`))
  assert.match(cs['faq-hosting'], new RegExp(`${config.HOSTING_ANNUAL_USD} USD`))
  assert.match(cs['faq-chyba'], new RegExp(`${config.MAX_AUTO_FIX_ATTEMPTS} opravách`))
  // Facts the answers rest on.
  assert.match(read('app/(marketing)/terms/page.tsx'), /nepropadají, dokud účet existuje/)
  assert.match(read('app/api/cron/hosting/route.ts'), /Store data is NEVER deleted/)
  assert.doesNotMatch(read('app/api/domains/connect/route.ts'), /debit/, 'connecting a domain is free')
  assert.match(read('app/api/export/route.ts'), /alreadyPaid \? 0 : EXPORT_COST/)
  const ld = JSON.parse(faqJsonLd(quanteFaq('en')))
  assert.equal(ld['@type'], 'FAQPage')
  assert.equal(ld.mainEntity.length, ids.length)
  assert.ok(!faqJsonLd([{ id: 'x', q: '</script>', a: 'a' }]).includes('</script>'))
  assert.match(read('app/(site)/_components/quante/QuantePricing.tsx'), /application\/ld\+json[\s\S]*faqJsonLd\(faq\)/)
})

test('styles: scoped and tokens only', () => {
  const css = read('app/(site)/site.css')
  const block = css.slice(css.indexOf('/* one table of the credit packs'), css.indexOf('/* the full price table: folded on phones */'))
  assert.ok(block.length > 500)
  for (const line of block.split('\n').filter((l) => l.includes('{') && !l.startsWith('@media') && !l.startsWith('/*'))) {
    assert.match(line.trim(), /^(\.ad |@media)/, line)
  }
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b|rgba?\(/i, 'tokens only')
})
