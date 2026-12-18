// Every product of ours has its own page on assetradigital.agency (owner 2026-12-14): Quante, Qgent,
// Qads, Qails and Branka at /produkty/<slug>, Kapsa / El. Sklad / DocThink on their own pages. The
// product strip, the showcase cards, the menu and the footer link there; „Chci podobné“ fills the
// contact form on the same page (need + first line, source 'produkt') and sends nothing by itself.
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
const { products, landingProducts, productBySlug, ASSETRA_MODULE_PAGES } = await import('../content/assetra/products.ts')
const { aiProductNames, aiBuilt } = await import('../content/assetra/ai.ts')
const { LEAD_NEEDS, leadSource } = await import('../lib/assetra/lead.ts')
const { SITE_PATHS } = await import('../lib/domains.ts')
const { AGENT_PRODUCT_SLUGS, agentPageId } = await import('../lib/agents/page-ids.ts')

test('every product once, each with its own page on the website and a real lead-form need', () => {
  const names = ['QuanteCode', 'Qgent', 'Qads', 'Qails', 'Kapsa', 'El. Sklad', 'DocThink', 'Branka']
  assert.deepEqual(products.map((p) => p.name.replace(/\u00a0/g, ' ')).sort(), [...names].sort())
  assert.equal(new Set(products.map((p) => p.path)).size, products.length)
  for (const p of products) {
    assert.match(p.path, /^\/[a-z/-]+$/, `${p.slug}: a path on this website, never another host`)
    assert.ok(LEAD_NEEDS.includes(p.need), `${p.slug}: need must be a lead-form chip`)
    assert.match(p.similar, new RegExp(`^Chci něco podobného jako `), p.slug)
    assert.ok(p.short.length > 10 && p.end.title && p.end.text, p.slug)
  }
  assert.equal(productBySlug('qails').status, 'dev', 'Qails is still in development')
})

test('landings: /produkty/<slug>, every page file exists, the agents know the same slugs', () => {
  const slugs = landingProducts().map((p) => p.slug)
  assert.deepEqual([...slugs].sort(), [...AGENT_PRODUCT_SLUGS].sort())
  for (const p of landingProducts()) {
    assert.equal(p.path, '/produkty/' + p.slug)
    assert.ok(p.landing.features.length >= 3 && p.landing.audience.length >= 2, p.slug)
    assert.equal(agentPageId(p.path, 'site'), 'produkt:' + p.slug)
  }
  for (const p of products.filter((x) => !x.landing)) {
    assert.ok(existsSync(new URL(`app/(site)/(web)/l/[lang]${p.path}/page.tsx`, ROOT)), `${p.slug}: own page`)
  }
  assert.ok(existsSync(new URL('app/(site)/(web)/l/[lang]/produkty/[slug]/page.tsx', ROOT)))
  assert.ok(existsSync(new URL('app/(site)/(web)/l/[lang]/produkty/page.tsx', ROOT)))
  assert.ok(SITE_PATHS.includes('/produkty') && SITE_PATHS.includes('/produkty/:path*'), 'website host only')
  assert.equal(agentPageId('/produkty', 'site'), 'produkty')
  assert.match(read('app/sitemap.ts'), /landingProducts\(\)/)
})

test('the strip, the showcase cards, the menu and the footer lead to our own pages', () => {
  const paths = new Set(products.map((p) => p.path))
  for (const n of aiProductNames.items) assert.ok(paths.has(n.href), `strip: ${n.name} → ${n.href}`)
  for (const b of aiBuilt.items) assert.ok(paths.has(b.href), `showcase: ${b.title} → ${b.href}`)
  for (const href of Object.values(ASSETRA_MODULE_PAGES)) assert.ok(paths.has(href))
  assert.match(read('app/(site)/_components/SiteHeader.tsx'), /pageFor(=\{|: )ASSETRA_MODULE_PAGES/)
  assert.match(read('app/(site)/_components/SiteFooter.tsx'), /ASSETRA_MODULE_PAGES\[p\.slug\]/)
  assert.match(read('app/(site)/_components/SiteHeader.tsx'), /branka/)
  assert.doesNotMatch(read('content/assetra/ai.ts'), /href: 'https:\/\/branka-site[^']*', font/, 'Branka in the strip goes to its page here')
})

test('„Chci podobné“ fills the form on the same page and never sends anything itself', () => {
  const cta = read('app/(site)/_components/products/SimilarCta.tsx')
  assert.match(cta, /href="#kontakt"/)
  assert.match(cta, /pickNeed\(\{ potreba: need, zprava: message, via \}\)/)
  assert.match(cta, /via = 'produkt'/, "a product page's lead is stored as 'produkt' unless told otherwise")
  assert.doesNotMatch(cta, /fetch\(/)
  const form = read('app/(site)/_components/home/LeadForm.tsx')
  assert.match(form, /if \(p\.via\) setVia\(p\.via\)/)
  assert.match(form, /z\.trim\(\) \? z : p\.zprava/, 'a message the visitor wrote is never overwritten')
  assert.equal(leadSource('produkt'), 'produkt')
  // every page that shows the button also has the form
  const sec = read('app/(site)/_components/products/sections.tsx')
  assert.match(sec, /<Contact num=/)
  for (const f of ['kapsa', 'el-sklad', 'docthink']) {
    assert.match(read(`app/(site)/_components/${f}/sections.tsx`), /<ProductClose slug="[a-z-]+" num="\d\d" \/>/, f)
  }
})

test('nothing invented: no company ids, no hidden customer, no external host for our own pages', () => {
  const src = read('content/assetra/products.ts') + read('app/(site)/_components/products/sections.tsx')
  assert.doesNotMatch(src, /IMCO|s\.r\.o\.|IČO|DIČ/)
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,6}\b/, 'tokens only')
})
