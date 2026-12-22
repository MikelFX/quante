// Qgent → ChatGPT Ads readiness (lib/feeds/openai.ts, CLAUDE.md §13zq): reading products from a
// Google feed, Shopify and JSON-LD, the OpenAI feed rows and the problems that keep a product out,
// CSV / JSONL, the store's policies, pixel and country, and the CS + EN checklist.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const src = (f) => readFileSync(ROOT + f, 'utf8')
const O = await import('../lib/feeds/openai.ts')

const CTX = { sellerName: 'HLÍNA', sellerUrl: 'https://hlina.cz', storeCountry: 'CZ', currency: 'CZK', privacyUrl: 'https://hlina.cz/ochrana', termsUrl: 'https://hlina.cz/podminky', returnsUrl: 'https://hlina.cz/vraceni' }
const P = (over = {}) => ({
  id: 'mlha', title: 'Hrnek Mlha', description: 'Ručně točený hrnek, 300 ml.', url: 'https://hlina.cz/products/mlha',
  images: ['https://hlina.cz/mlha.jpg', 'https://hlina.cz/mlha-2.jpg'], price: 489, compareAtPrice: null, currency: 'CZK',
  availability: 'in_stock', brand: 'HLÍNA', gtin: '4006381333931', mpn: null, category: 'Keramika > Hrnky', ...over,
})

test('Quante store Google feed → sources (sale price, brand, gtin, availability)', () => {
  const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<item><g:id>mlha</g:id><g:title>Hrnek &amp; podšálek Mlha</g:title><g:description><![CDATA[Ručně <b>točený</b>.]]></g:description>
<g:link>https://hlina.cz/products/mlha</g:link><g:image_link>https://hlina.cz/a.jpg</g:image_link><g:additional_image_link>https://hlina.cz/b.jpg</g:additional_image_link>
<g:availability>in_stock</g:availability><g:price>589.00 CZK</g:price><g:sale_price>489.00 CZK</g:sale_price><g:brand>HLÍNA</g:brand><g:gtin>4006381333931</g:gtin></item>
<item><g:id>vaza</g:id><g:title>Váza</g:title><g:price>1290.00 CZK</g:price><g:availability>out_of_stock</g:availability></item>
</channel></rss>`
  const list = O.fromGoogleRss(xml, 'https://hlina.cz')
  assert.equal(list.length, 2)
  assert.equal(list[0].title, 'Hrnek & podšálek Mlha')
  assert.match(list[0].description, /Ručně\s+točený/)
  assert.equal(list[0].price, 489)
  assert.equal(list[0].compareAtPrice, 589)
  assert.equal(list[0].currency, 'CZK')
  assert.deepEqual(list[0].images, ['https://hlina.cz/a.jpg', 'https://hlina.cz/b.jpg'])
  assert.equal(list[1].availability, 'out_of_stock')
  assert.deepEqual(O.fromGoogleRss('<rss><channel><item><title>x</title></item></channel></rss>', 'https://a.cz'), [], 'not a Google feed')
})

test('Shopify products.json and JSON-LD', () => {
  const shop = O.fromShopify({ products: [{ id: 7, handle: 'mug', title: 'Mug', body_html: '<p>Nice</p>', vendor: 'Acme', product_type: 'Mugs', images: [{ src: '//cdn.shop/mug.png' }], variants: [{ price: '20.00', compare_at_price: '25.00', available: false, barcode: '4006381333931' }, { price: '18.00', available: true, barcode: '' }] }] }, 'https://acme.com', 'EUR')
  assert.equal(shop[0].brand, 'Acme')
  assert.equal(shop[0].price, 18)
  assert.equal(shop[0].availability, 'in_stock')
  assert.equal(shop[0].url, 'https://acme.com/products/mug')
  assert.equal(shop[0].images[0], 'https://cdn.shop/mug.png')

  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Káva Etiopie","sku":"ET-1","gtin13":"4006381333931","brand":{"@type":"Brand","name":"Pražírna"},"description":"Květinová.","image":["/et.jpg"],"offers":{"@type":"Offer","price":"329","priceCurrency":"CZK","availability":"https://schema.org/InStock"}}]}</script>`
  const ld = O.fromJsonLd(html, 'https://prazirna.cz/produkt/etiopie')
  assert.equal(ld.length, 1)
  assert.equal(ld[0].id, 'ET-1')
  assert.equal(ld[0].brand, 'Pražírna')
  assert.equal(ld[0].gtin, '4006381333931')
  assert.equal(ld[0].availability, 'in_stock')
  assert.equal(ld[0].images[0], 'https://prazirna.cz/et.jpg')
  assert.equal(ld[0].url, 'https://prazirna.cz/produkt/etiopie')
  assert.equal(O.availabilityOf('http://schema.org/OutOfStock'), 'out_of_stock')
  assert.equal(O.availabilityOf('PreOrder'), 'pre_order')
  assert.equal(O.availabilityOf('whatever'), null)
  // the same product read on the home page (thin) and its own page (full) counts once, the full one wins
  const merged = O.mergeSources([[P({ description: '', gtin: null })], [P()]])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].gtin, '4006381333931')
})

test('a complete product becomes one row with OpenAI’s values', () => {
  const f = O.buildOpenAiFeed([P({ price: 489, compareAtPrice: 589 })], CTX)
  assert.equal(f.rows.length, 1)
  const r = f.rows[0]
  assert.equal(r.price, '589.00 CZK', 'regular price in price')
  assert.equal(r.sale_price, '489.00 CZK', 'the lower current price in sale_price')
  assert.equal(r.availability, 'in_stock')
  assert.equal(r.brand, 'HLÍNA')
  assert.equal(r.seller_name, 'HLÍNA')
  assert.equal(r.gtin, '4006381333931')
  assert.deepEqual(r.target_countries, ['CZ'])
  assert.equal(r.store_country, 'CZ')
  assert.equal(r.is_ads_eligible, true)
  assert.equal(r.is_eligible_checkout, false)
  assert.equal(r.return_policy, CTX.returnsUrl)
  assert.deepEqual(r.additional_image_urls, ['https://hlina.cz/mlha-2.jpg'])
  assert.deepEqual(f.issues, [])
  assert.equal(O.oaiMoney(1290, 'jpy'), '1290 JPY')
  assert.equal(O.oaiMoney(79.9, 'USD'), '79.90 USD')
})

test('what keeps a product out (error) and what only weakens it (warn)', () => {
  const f = O.buildOpenAiFeed([
    P({ id: 'a', description: '' }),
    P({ id: 'b', images: [] }),
    P({ id: 'c', price: null }),
    P({ id: 'd', url: 'http://hlina.cz/products/d' }),
    P({ id: 'e', currency: null }),
    P({ id: 'f', brand: null, gtin: '1234567890123', availability: null, title: 'x'.repeat(200), images: ['https://hlina.cz/f.webp'] }),
  ], { ...CTX, currency: null })
  const codes = (id) => f.issues.filter((i) => i.id === id).map((i) => i.code).sort()
  assert.deepEqual(codes('a'), ['no_description'])
  assert.deepEqual(codes('b'), ['no_image'])
  assert.deepEqual(codes('c'), ['no_price'])
  assert.deepEqual(codes('d'), ['not_https'])
  assert.deepEqual(codes('e'), ['no_currency'])
  assert.deepEqual(codes('f'), ['availability_unknown', 'bad_gtin', 'brand_from_store', 'image_format', 'title_cut'])
  assert.equal(f.rows.length, 1)
  const r = f.rows[0]
  assert.equal(r.item_id, 'f')
  assert.equal(r.brand, 'HLÍNA', 'store name stands in for a missing brand')
  assert.equal(r.availability, 'unknown')
  assert.equal(r.gtin, undefined, 'an invalid barcode is never sent')
  assert.ok(String(r.title).length <= 150)
  assert.equal(f.stats.left, 5)
  for (const code of Object.keys(O.ISSUE_LEVEL)) {
    assert.ok(O.ISSUE_TEXT[code].cs && O.ISSUE_TEXT[code].en, code)
  }
})

test('ids stay unique and ≤ 100; CSV and JSONL', () => {
  const f = O.buildOpenAiFeed([P({ id: 'x', title: 'Hrnek, "Mlha"\nnový' }), P({ id: 'x', url: 'https://hlina.cz/products/y' })], CTX)
  assert.deepEqual(f.rows.map((r) => r.item_id), ['x', 'x-2'])
  const csv = O.toCsv(f.rows)
  const lines = csv.trim().split('\r\n')
  assert.equal(lines[0], O.OAI_COLUMNS.join(','))
  assert.ok(csv.includes('"Hrnek, ""Mlha"" nový"') || csv.includes('"Hrnek, ""Mlha""'), 'quotes and commas escaped')
  assert.ok(lines[1].includes(',CZ,CZ,'), 'target_countries then store_country')
  const jl = O.toJsonl(f.rows).trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(jl.length, 2)
  assert.deepEqual(jl[0].target_countries, ['CZ'])
  assert.equal(jl[0].is_ads_eligible, true)
  assert.equal(O.toJsonl([]), '')
  const long = O.buildOpenAiFeed([P({ id: 'z'.repeat(140) })], CTX)
  assert.equal(String(long.rows[0].item_id).length, 100)
})

test('pixel, policy links and the store’s country', () => {
  assert.equal(O.pixelInHtml('<script src="https://bzrcdn.openai.com/sdk/oaiq.min.js"></script>'), true)
  assert.equal(O.pixelInHtml('<script>oaiq("init",{pixelId:"x"})</script>'), true)
  assert.equal(O.pixelInHtml('<script>gtag("config")</script>'), false)
  const html = `<footer><a href="/obchodni-podminky">Obchodní podmínky</a><a href="/gdpr">Ochrana osobních údajů</a><a href="/reklamace">Reklamace a vrácení</a></footer>`
  assert.deepEqual(O.policyLinks(html, 'https://a.cz/'), { privacy: 'https://a.cz/gdpr', terms: 'https://a.cz/obchodni-podminky', returns: 'https://a.cz/reklamace' })
  assert.equal(O.storeCountry('https://shop.cz', 'EUR', 'en'), 'CZ')
  assert.equal(O.storeCountry('https://shop.com', 'CZK', 'en'), 'CZ')
  assert.equal(O.storeCountry('https://shop.com', 'EUR', 'de-AT'), 'DE')
  assert.equal(O.storeCountry('https://shop.com', null, ''), null)
  assert.equal(O.ADS_EU_MARKETS.length, 31)
  assert.ok(O.ADS_EU_MARKETS.includes('CZ') && O.ADS_EU_MARKETS.includes('SK'))
})

test('the checklist in CS and EN: same items, honest statuses', () => {
  const feed = O.buildOpenAiFeed([P(), P({ id: 'b', gtin: null, url: 'https://hlina.cz/products/b' })], CTX)
  const input = { https: true, country: 'CZ', feed, pixel: false, quanteStore: true, policies: { privacy: 'p', terms: 't', returns: 'r' } }
  const cs = O.readiness(input, 'cs')
  const en = O.readiness(input, 'en')
  assert.deepEqual(cs.map((i) => i.id), en.map((i) => i.id))
  assert.deepEqual(cs.map((i) => i.id), ['business', 'market', 'https', 'feed', 'quality', 'identifiers', 'policies', 'pixel', 'conversions', 'chat'])
  const by = Object.fromEntries(cs.map((i) => [i.id, i]))
  assert.equal(by.market.status, 'ok')
  assert.equal(by.feed.status, 'ok')
  assert.equal(by.identifiers.status, 'warn', '50 % EAN')
  assert.equal(by.pixel.status, 'todo')
  assert.match(by.pixel.title, /v našich obchodech/)
  assert.equal(by.conversions.status, 'todo', 'conversions can’t be seen from outside')
  assert.equal(by.chat.status, 'info')
  assert.equal(by.business.status, 'todo', 'the ChatGPT business profile can’t be seen from outside')
  assert.match(by.business.href, /^https:\/\/help\.openai\.com\//)
  assert.match(by.business.why, /Business Hub/)
  for (const i of [...cs, ...en]) assert.ok(i.title && i.why, i.id)
  assert.deepEqual(O.readinessScore(en), { done: 5, of: 6 })

  const empty = O.readiness({ ...input, feed: O.buildOpenAiFeed([], CTX), country: 'JP', https: false, quanteStore: false, policies: { privacy: null, terms: null, returns: 'r' } }, 'en')
  const e = Object.fromEntries(empty.map((i) => [i.id, i]))
  assert.equal(e.feed.status, 'fail')
  assert.equal(e.market.status, 'warn')
  assert.equal(e.https.status, 'fail')
  assert.equal(e.quality, undefined, 'no products → no quality line')
  assert.match(e.policies.title, /terms and privacy policy/)
  assert.match(e.pixel.why, /Ads Manager/)
})

test('wiring: route is signed-in + free, panel builds the download from the rows, styles scoped + tokens only', () => {
  const route = src('app/api/qgent/chatgpt-ads/route.ts')
  assert.match(route, /auth\(\)/)
  assert.match(route, /rights !== true/)
  assert.doesNotMatch(route, /debit|anthropic|MODELS/, 'free, no model call')
  const server = src('lib/qgent/chatgpt-ads.ts')
  assert.match(server, /scanFetch/, 'network only through the Qscan fetcher')
  assert.doesNotMatch(server, /\bfetch\(/)
  const panel = src('app/qgent/ChatGptAdsPanel.tsx')
  assert.match(panel, /toCsv\(report\.feed\.rows\)/)
  assert.match(panel, /\/api\/qgent\/chatgpt-ads/)
  assert.match(src('app/qgent/QgentSwarmClient.tsx'), /<ChatGptAdsPanel /)
  const css = src('app/qgent/qgent.css')
  const start = css.indexOf('ChatGPT Ads readiness')
  const end = css.indexOf('/*', start + 30)
  const block = css.slice(start, end > 0 ? end : undefined).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[^*]*\*\//, '')
  for (const m of block.matchAll(/^([^@\s/][^{]*)\{/gm)) assert.match(m[1].trim(), /^\.qg-oa/, m[1])
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i, 'no hex colours')
})
