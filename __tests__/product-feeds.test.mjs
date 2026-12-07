// Product feeds (2026-12-07, CLAUDE.md §13ze): the files every generated store carries
// (lib/store-template/feeds.ts → /feeds/google.xml, meta.xml, heureka.xml, zbozi.xml, check.json),
// the platform's Feeds panel rules (lib/feeds/model.ts) and the barcode check shared with the
// Studio and the supplier catalog (lib/feeds/gtin.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'
import { spawnSync } from 'node:child_process'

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

const F = await import('../lib/store-template/feeds.ts')
const B = await import('../lib/store-template/build.ts')
const M = await import('../lib/feeds/model.ts')
const G = await import('../lib/feeds/gtin.ts')
const P = await import('../lib/store-products.ts')

// The store's pure core, loaded straight from the string the store gets.
const CORE_SRC = F.FEED_FILES['lib/product-feeds.ts']
const dir = mkdtempSync(join(tmpdir(), 'product-feeds-'))
writeFileSync(join(dir, 'product-feeds.ts'), CORE_SRC)
const S = await import(pathToFileURL(join(dir, 'product-feeds.ts')).href)

const item = (over = {}) => ({
  id: 'p1',
  name: 'Etiopie Yirgacheffe 250 g',
  description: 'Květinová, citrus.',
  url: 'https://kafe.example/products/etiopie',
  images: ['https://kafe.example/img/e.jpg', 'https://cdn.example/e2.jpg'],
  price: 289,
  compareAtPrice: null,
  available: true,
  brand: null,
  gtin: null,
  sku: null,
  ...over,
})

const input = (over = {}) => ({
  origin: 'https://kafe.example',
  title: 'Kafe u Lípy',
  description: 'Pražírna v Brně.',
  currency: 'CZK',
  country: 'CZ',
  storeBrand: 'Kafe u Lípy',
  items: [
    item(),
    item({ id: 'p2', name: 'Kolumbie Huila', description: 'Čokoláda.', url: 'https://kafe.example/products/kolumbie', price: 259, compareAtPrice: 299, brand: 'Huila Farms', gtin: '8594001021499' }),
    item({ id: 'p3', name: 'Mlýnek', description: '', url: 'https://kafe.example/products/mlynek', price: 1290, available: false }),
  ],
  shipping: [
    { id: 'zasilkovna', label: 'Zásilkovna / Packeta', price: 79 },
    { id: 'ppl', label: 'PPL — home delivery', price: 119 },
    { id: 'balikovna', label: 'Balíkovna', price: 69 },
    { id: 'custom', label: 'Kurýr po Brně', price: 150 },
  ],
  freeShippingFrom: 1000,
  codFee: 39,
  ...over,
})

const items = (xml, tag) => xml.split(`<${tag}>`).slice(1).map((s) => s.split(`</${tag}>`)[0])
const val = (chunk, tag) => {
  const m = chunk.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))
  return m ? m[1] : null
}
const all = (chunk, tag) => [...chunk.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map((m) => m[1])

const XMLLINT = spawnSync('xmllint', ['--version']).status === 0
function wellFormed(xml) {
  const r = spawnSync('xmllint', ['--noout', '-'], { input: xml })
  assert.equal(r.status, 0, r.stderr?.toString())
}

test('store core: pure, white-label, safe inside a String.raw template', () => {
  assert.doesNotMatch(CORE_SRC, /^import /m, 'the core has no imports')
  for (const [path, src] of Object.entries(F.FEED_FILES)) {
    assert.doesNotMatch(src, /\$\{/, `${path}: no dollar-brace`)
    assert.doesNotMatch(src, /`/, `${path}: no backtick`)
    assert.doesNotMatch(src, /quantecode|assetra|Quante|Higgsfield/i, `${path} white-label`)
  }
  // The escapes stay escapes in the store's file (the platform must not turn them into raw characters).
  assert.ok(CORE_SRC.includes('\\u0000-\\u0008'), 'control-character class written as escapes')
  assert.ok(CORE_SRC.includes('[\\u0300-\\u036f]'), 'accent class written as escapes')
  assert.deepEqual(S.FEED_PATH, M.FEED_PATH, 'the panel shows the store’s own paths')
  assert.equal(S.CHECK_PATH, M.CHECK_PATH)
  assert.deepEqual([...S.FEED_CHANNELS], [...M.FEED_CHANNELS])
})

test('Google: the required fields, sale price, brand, identifiers, shipping per method', () => {
  const f = S.buildFeed('google', input())
  assert.equal(f.items, 3)
  assert.deepEqual(f.skipped, [])
  assert.equal(f.note, null)
  assert.ok(f.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'))
  assert.match(f.xml, /<title>Kafe u Lípy<\/title><link>https:\/\/kafe\.example<\/link><description>Pražírna v Brně\.<\/description>/)
  const [a, b, c] = items(f.xml, 'item')
  assert.equal(val(a, 'g:id'), 'p1')
  assert.equal(val(a, 'g:title'), 'Etiopie Yirgacheffe 250 g')
  assert.equal(val(a, 'g:link'), 'https://kafe.example/products/etiopie')
  assert.equal(val(a, 'g:image_link'), 'https://kafe.example/img/e.jpg')
  assert.deepEqual(all(a, 'g:additional_image_link'), ['https://cdn.example/e2.jpg'])
  assert.equal(val(a, 'g:availability'), 'in_stock')
  assert.equal(val(a, 'g:price'), '289.00 CZK')
  assert.equal(val(a, 'g:sale_price'), null)
  assert.equal(val(a, 'g:condition'), 'new')
  assert.equal(val(a, 'g:brand'), 'Kafe u Lípy', 'own goods carry the store’s name')
  assert.equal(val(a, 'g:identifier_exists'), 'no')
  // Shipping: every method with its price, free from the threshold, in the store's currency.
  const ship = items(a, 'g:shipping')
  assert.equal(ship.length, 4)
  assert.deepEqual(ship.map((s) => [val(s, 'g:country'), val(s, 'g:price')]), [['CZ', '79.00 CZK'], ['CZ', '119.00 CZK'], ['CZ', '69.00 CZK'], ['CZ', '150.00 CZK']])
  assert.equal(val(ship[0], 'g:service'), 'Zásilkovna / Packeta')
  // A discount: price = the price before, sale_price = what it costs now.
  assert.equal(val(b, 'g:price'), '299.00 CZK')
  assert.equal(val(b, 'g:sale_price'), '259.00 CZK')
  assert.equal(val(b, 'g:brand'), 'Huila Farms')
  assert.equal(val(b, 'g:gtin'), '8594001021499')
  assert.equal(val(b, 'g:identifier_exists'), null)
  // Out of stock stays in the Google feed (marked), and a missing description becomes the name.
  assert.equal(val(c, 'g:availability'), 'out_of_stock')
  assert.equal(val(c, 'g:description'), 'Mlýnek')
  // Free shipping from 1000 (the grinder costs 1290).
  assert.deepEqual(items(c, 'g:shipping').map((s) => val(s, 'g:price')), ['0.00 CZK', '0.00 CZK', '0.00 CZK', '0.00 CZK'])
  if (XMLLINT) wellFormed(f.xml)
})

test('Meta: Meta’s availability words, a brand on every item, no Google-only fields', () => {
  const f = S.buildFeed('meta', input())
  const [a, , c] = items(f.xml, 'item')
  assert.equal(val(a, 'g:availability'), 'in stock')
  assert.equal(val(c, 'g:availability'), 'out of stock')
  assert.equal(val(a, 'g:brand'), 'Kafe u Lípy')
  assert.doesNotMatch(f.xml, /g:shipping|g:identifier_exists/)
  if (XMLLINT) wellFormed(f.xml)
})

test('Heureka: ids it accepts, the maker in the name, EAN-13 only, deliveries with cash on delivery', () => {
  const f = S.buildFeed('heureka', input({
    items: [
      ...input().items,
      item({ id: 'kávovar černý / 2', name: 'Kávovar', url: 'https://kafe.example/products/kavovar', gtin: '96385074' }),
    ],
  }))
  assert.ok(f.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<SHOP>\n'))
  assert.equal(f.items, 3, 'the sold-out grinder is left out')
  assert.deepEqual(f.skipped, [{ id: 'p3', name: 'Mlýnek', reason: 'out of stock' }])
  const [a, b, k] = items(f.xml, 'SHOPITEM')
  assert.equal(val(a, 'ITEM_ID'), 'p1')
  assert.equal(val(a, 'PRODUCTNAME'), 'Etiopie Yirgacheffe 250 g')
  assert.equal(val(a, 'MANUFACTURER'), null, 'own goods: no maker invented')
  assert.equal(val(a, 'PRICE_VAT'), '289.00')
  assert.equal(val(a, 'DELIVERY_DATE'), '0')
  assert.deepEqual(all(a, 'IMGURL_ALTERNATIVE'), ['https://cdn.example/e2.jpg'])
  const del = items(a, 'DELIVERY')
  assert.deepEqual(del.map((d) => [val(d, 'DELIVERY_ID'), val(d, 'DELIVERY_PRICE'), val(d, 'DELIVERY_PRICE_COD')]), [
    ['ZASILKOVNA', '79.00', '118.00'], ['PPL', '119.00', '158.00'], ['BALIKOVNA_DEPOTAPI', '69.00', '108.00'],
  ], 'custom delivery is left to the account settings')
  assert.equal(val(b, 'PRODUCTNAME'), 'Huila Farms Kolumbie Huila', 'the maker leads the name')
  assert.equal(val(b, 'PRODUCT'), 'Kolumbie Huila')
  assert.equal(val(b, 'MANUFACTURER'), 'Huila Farms')
  assert.equal(val(b, 'EAN'), '8594001021499')
  const kid = val(k, 'ITEM_ID')
  assert.match(kid, /^[A-Za-z0-9_-]{1,36}$/)
  assert.equal(kid, S.feedId('kávovar černý / 2', 36, true), 'the same id on every fetch')
  assert.equal(val(k, 'EAN'), null, 'Heureka takes EAN-13 only')
  // No cash on delivery → no COD price.
  const noCod = S.buildFeed('heureka', input({ codFee: null }))
  assert.doesNotMatch(noCod.xml, /DELIVERY_PRICE_COD/)
  if (XMLLINT) wellFormed(f.xml)
})

test('Zboží.cz: namespace, price before a discount, a description, one offer per name', () => {
  const f = S.buildFeed('zbozi', input({
    items: [
      ...input().items,
      item({ id: 'p4', name: 'Etiopie  yirgacheffe 250 G', url: 'https://kafe.example/products/etiopie-2' }),
      item({ id: 'p5', name: 'Dárkový poukaz', description: '', url: 'https://kafe.example/products/poukaz' }),
      item({ id: 'p6', name: 'Filtry', url: 'https://kafe.example/products/filtry', gtin: '96385074' }),
    ],
  }))
  assert.ok(f.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<SHOP xmlns="http://www.zbozi.cz/ns/offer/1.0">\n'))
  assert.deepEqual(f.skipped.map((s) => [s.id, s.reason]), [
    ['p3', 'out of stock'],
    ['p4', 'the same name as another product'],
    ['p5', 'no description'],
  ])
  const [a, b, c] = items(f.xml, 'SHOPITEM')
  assert.equal(val(a, 'PRICE_BEFORE_DISCOUNT'), null)
  assert.equal(val(b, 'PRICE_VAT'), '259.00')
  assert.equal(val(b, 'PRICE_BEFORE_DISCOUNT'), '299.00')
  assert.equal(val(b, 'DELIVERY_DATE'), '0')
  assert.deepEqual(items(b, 'DELIVERY').map((d) => val(d, 'DELIVERY_ID')), ['ZASILKOVNA', 'PPL', 'CESKA_POSTA_BALIKOVNA'])
  assert.equal(val(c, 'EAN'), '96385074', 'Zboží.cz takes EAN-8 too')
  if (XMLLINT) wellFormed(f.xml)
})

test('currencies: Zboží.cz CZK only, Heureka CZK or EUR — an empty feed says why', () => {
  const eur = input({ currency: 'EUR' })
  assert.equal(S.buildFeed('heureka', eur).note, null)
  assert.match(S.buildFeed('heureka', eur).xml, /<PRICE_VAT>289\.00<\/PRICE_VAT>/)
  const z = S.buildFeed('zbozi', eur)
  assert.equal(z.items, 0)
  assert.match(z.note, /Czech crowns only/)
  assert.match(S.buildFeed('heureka', input({ currency: 'USD' })).note, /CZK \(heureka\.cz\) or EUR/)
  assert.equal(S.buildFeed('google', input({ currency: 'USD', country: 'us' })).note, null)
  assert.match(S.buildFeed('google', input({ currency: 'USD', country: 'us' })).xml, /<g:country>US<\/g:country>/)
})

test('text is always valid XML: escaped, no control characters, no broken surrogates, no markup', () => {
  const nasty = item({
    id: 'p&<1>',
    name: 'Tom & Jerry <b>"best"</b> \u0001čaj\uD800 \'s',
    description: '<p>Line one</p>\n\n<script>x</script>  spaced\u000B',
    url: 'https://kafe.example/products/tom?a=1&b=2',
  })
  for (const c of S.FEED_CHANNELS) {
    const f = S.buildFeed(c, input({ items: [nasty] }))
    assert.equal(f.items, 1, c)
    assert.doesNotMatch(f.xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/, `${c}: no control characters`)
    assert.doesNotMatch(f.xml, /[\uD800-\uDFFF]/, `${c}: no lone surrogates`)
    assert.doesNotMatch(f.xml, /<b>|<p>|<script>/, `${c}: markup is text, never elements`)
    assert.match(f.xml, /Tom &amp; Jerry &quot;best&quot; čaj &apos;s/, c)
    assert.match(f.xml, /tom\?a=1&amp;b=2/, c)
    if (XMLLINT) wellFormed(f.xml)
  }
  assert.equal(S.xmlText('a😀b'), 'a😀b', 'a whole emoji stays')
})

test('limits: long names cut at a word, long ids hashed, photos and addresses each channel can take', () => {
  const long = 'Velmi '.repeat(60).trim()
  const f = S.buildFeed('google', input({ items: [item({ name: long })] }))
  const title = val(items(f.xml, 'item')[0], 'g:title')
  assert.ok(title.length <= 150 && !title.endsWith(' ') && title.endsWith('Velmi'))
  const id60 = 'x'.repeat(60)
  assert.equal(S.feedId(id60, 50, false).length, 50)
  assert.notEqual(S.feedId('a b', 36, true), S.feedId('a-b', 36, true), 'ids that differ only in forbidden characters never meet')
  assert.equal(S.feedId('a-b', 36, true), 'a-b')
  // Heureka and Zboží take photo addresses up to 255 characters, Heureka product addresses up to 300.
  const longPhoto = 'https://kafe.example/' + 'i'.repeat(250) + '.jpg'
  const h = S.buildFeed('heureka', input({ items: [item({ images: [longPhoto] }), item({ id: 'p2', url: 'https://kafe.example/' + 'u'.repeat(300) })] }))
  assert.deepEqual(h.skipped.map((s) => s.reason), ['the photo address is too long', 'the product address is too long'])
  assert.equal(S.buildFeed('google', input({ items: [item({ images: [longPhoto] })] })).items, 1, 'Google takes it')
  // No photo or no price → out everywhere; two products with one id → the second is out.
  const g = S.buildFeed('google', input({ items: [item({ images: [] }), item({ id: 'p2', price: 0 }), item({ id: 'p9' }), item({ id: 'p9', name: 'Dvojník' })] }))
  assert.deepEqual(g.skipped.map((s) => s.reason), ['no photo', 'no price', 'the same id as another product'])
})

test('barcodes: the store and the platform run the same check', () => {
  const cases = ['8594001021499', '8594001021490', '4006381333931', '96385074', '036000291452', '12345678901231', '00000000', '859 4001 02149 9', '8594-0010-2149-9', '123', 'abc', '', null, 85940010214]
  for (const v of cases) assert.equal(S.validGtin(v), G.validGtin(v), String(v))
  assert.equal(G.validGtin('859 4001 02149 9'), '8594001021499')
  assert.equal(G.validGtin('00000000'), null)
  // A catalog product with only a numeric SKU: the SKU counts when it is a real barcode.
  const f = S.buildFeed('google', input({ items: [item({ sku: '4006381333931' }), item({ id: 'p2', sku: '12345' })] }))
  const [a, b] = items(f.xml, 'item')
  assert.equal(val(a, 'g:gtin'), '4006381333931')
  assert.equal(val(b, 'g:gtin'), null)
})

test('check.json: what each feed holds, read back by the panel', () => {
  const many = Array.from({ length: 60 }, (_, i) => item({ id: `s${i}`, name: `Sold out ${i}`, available: false }))
  const check = S.feedCheck(input({ items: [...input().items, ...many] }))
  assert.equal(check.version, 1)
  assert.equal(check.products, 63)
  assert.equal(check.channels.google.items, 63)
  assert.equal(check.channels.heureka.items, 2)
  assert.equal(check.channels.heureka.skipped.length, 50, 'the list is capped')
  assert.equal(check.channels.heureka.skippedCount, 61)
  const parsed = M.parseFeedCheck(JSON.parse(JSON.stringify(check)))
  assert.ok(parsed)
  assert.equal(parsed.currency, 'CZK')
  assert.equal(parsed.channels.zbozi.skippedCount, 61)
  assert.equal(M.skipSummary(parsed.channels.heureka), '50 out of stock · 11 more')
  assert.equal(M.skipSummary({ skipped: [], skippedCount: 0 }), '')
  // Anything else is not the store's answer.
  for (const junk of [null, [], 'x', { version: 2 }, { version: 1, products: 1 }, { version: 1, products: 1, channels: { google: {} } }]) {
    assert.equal(M.parseFeedCheck(junk), null, JSON.stringify(junk))
  }
  const sneaky = M.parseFeedCheck({ ...check, channels: { ...check.channels, meta: { ...check.channels.meta, skipped: [{ id: 1, reason: 'x'.repeat(500) }, 'junk'] } } })
  assert.equal(sneaky.channels.meta.skipped.length, 1)
  assert.equal(sneaky.channels.meta.skipped[0].reason.length, 80)
})

test('panel rules: addresses on the store, update needed only for older builds, a guide per channel', () => {
  assert.equal(M.feedUrl('https://kafe.example/', 'zbozi'), 'https://kafe.example/feeds/zbozi.xml')
  assert.ok(M.FEEDS_SCAFFOLD_VERSION <= B.SCAFFOLD_VERSION)
  assert.equal(M.needsUpdate(8), true)
  assert.equal(M.needsUpdate(M.FEEDS_SCAFFOLD_VERSION), false)
  assert.equal(M.needsUpdate(null), false, 'unknown: ask the store itself')
  for (const c of M.FEED_CHANNELS) {
    const g = M.FEED_GUIDE[c]
    assert.ok(g.label && g.what && g.steps.length >= 2, c)
    assert.match(g.link.href, /^https:\/\//, c)
  }
})

test('scaffold: every store carries the feeds, locked, at /feeds/<channel>.xml', () => {
  const files = new Map(B.buildStoreFiles({ 'data/products.ts': 'export const products = []\n' }).map((f) => [f.path, f.content]))
  for (const p of Object.keys(F.FEED_FILES)) {
    assert.ok(files.has(p), p)
    assert.equal(files.get(p), F.FEED_FILES[p])
    assert.ok(B.PLATFORM_LOCKED_FILES.has(p), `${p} locked`)
    assert.ok(B.rejectAiStoreFile(p, 'export const x = 1\n'), `${p} is not AI-writable`)
  }
  const ai = new Map(B.buildStoreFiles({ 'lib/product-feeds.ts': 'export const hijack = 1\n' }).map((f) => [f.path, f.content]))
  assert.equal(ai.get('lib/product-feeds.ts'), CORE_SRC, 'an AI copy never replaces it')
  assert.match(files.get('next.config.ts'), /"source":"\/feeds\/:file","destination":"\/api\/feeds\/:file"/)
  assert.match(files.get('next.config.ts'), /"source":"\/\.well-known\/agent-shop\.json"/, 'the agent rewrites stay')
  assert.ok(B.SCAFFOLD_VERSION >= 9)
  // The data side reads the catalog like the agent layer and passes brand + barcode through.
  const data = F.FEED_FILES['lib/product-feeds-data.ts']
  assert.match(data, /loadShopInput\(request\)/)
  assert.match(data, /brand: text\(extra\.brand\)/)
  assert.match(data, /gtin: text\(extra\.gtin\)/)
  assert.match(data, /'Cache-Control': 'public, s-maxage=900/)
  // The store's product type knows the two fields.
  const types = [...files.values()].find((src) => /export interface StoreProduct \{/.test(src) && /gtin\?: string/.test(src))
  assert.ok(types, 'scaffold StoreProduct has brand + gtin')
})

test('Studio + catalog: brand and a real barcode survive saving products', () => {
  const p = P.sanitizeProduct({ id: 'a', name: 'Krém', price: 10, brand: '  Bylinka   Bio ', gtin: '8594-0010-2149-9' })
  assert.equal(p.brand, 'Bylinka Bio')
  assert.equal(p.gtin, '8594001021499')
  const bad = P.sanitizeProduct({ id: 'a', name: 'Krém', price: 10, brand: '', gtin: '8594001021490' })
  assert.equal(bad.brand, undefined)
  assert.equal(bad.gtin, undefined)
  // The Studio form keeps them (edit → save) and blocks a wrong barcode before saving.
  const studio = readFileSync(fileURLToPath(new URL('app/(app)/project/[id]/StudioClient.tsx', ROOT)), 'utf8')
  assert.match(studio, /brand: p\.brand \?\? '', gtin: p\.gtin \?\? ''/)
  assert.match(studio, /if \(productDraft\.gtin\.trim\(\) && !validGtin\(productDraft\.gtin\)\)/)
})
