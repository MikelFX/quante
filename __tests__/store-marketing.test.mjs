// Store cookie consent + the ad networks' pixels (scaffold 10, CLAUDE.md §13zf):
// lib/store-template/marketing.ts (lib/consent.ts, lib/marketing.ts, lib/marketing-client.ts,
// app/api/marketing, the cookie banner), the platform side (lib/marketing/model.ts, the Studio panel's
// API, the legal texts) and the order-status answer the purchase event is built from.
// Run: node --test __tests__/store-marketing.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const MK = await import('../lib/store-template/marketing.ts')
const B = await import('../lib/store-template/build.ts')
const F = await import('../lib/store-template/feeds.ts')
const T = await import('../lib/store-template/attribution.ts')
const P = await import('../lib/marketing/model.ts')
const AM = await import('../lib/attribution/model.ts')
const LE = await import('../lib/legal-templates-en.ts')

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const dir = mkdtempSync(join(tmpdir(), 'store-marketing-'))
const fileUrl = (name) => pathToFileURL(join(dir, name)).href

writeFileSync(join(dir, 'consent.ts'), MK.MARKETING_FILES['lib/consent.ts'])
writeFileSync(join(dir, 'marketing.ts'), MK.MARKETING_FILES['lib/marketing.ts'])
writeFileSync(join(dir, 'product-feeds.ts'), F.FEED_FILES['lib/product-feeds.ts'])
writeFileSync(join(dir, 'attribution.ts'), T.ATTRIBUTION_FILES['lib/attribution.ts'])
writeFileSync(join(dir, 'products.ts'), `export const products = [
  { id: 'mug-01', slug: 'blue-mug', name: 'Blue mug', price: 249, brand: 'Clay & Co' },
  { id: 'Čajová konvice / velká (1,5 l) — limitovaná edice 2026', slug: 'konvice', name: 'Konvice', price: 1210 },
]
`)
const C = await import(fileUrl('consent.ts'))
const M = await import(fileUrl('marketing.ts'))
const FEEDS = await import(fileUrl('product-feeds.ts'))

// ─── A fake browser ──────────────────────────────────────────────────────────────────────────

function browser({ path = '/', search = '', consent = null, cookies = {}, host = 'shop.example.cz', storageBlocked = false, fetchMap = {} } = {}) {
  const jar = new Map(Object.entries(cookies))
  const listeners = {}
  const store = new Map(consent ? [['cookie-consent', consent]] : [])
  const scripts = []
  const fetched = []
  const cookieWrites = []
  const env = {
    jar, store, scripts, fetched, cookieWrites, reloads: 0,
    fire(type, ev = { type }) { for (const f of listeners[type] ?? []) f(ev) },
  }
  const location = {
    pathname: path, search, hostname: host, protocol: 'https:', origin: `https://${host}`,
    get href() { return `https://${host}${location.pathname}${location.search}` },
    reload() { env.reloads++ },
  }
  const storage = {
    getItem(k) { if (storageBlocked) throw new Error('blocked'); return store.has(k) ? store.get(k) : null },
    setItem(k, v) { if (storageBlocked) throw new Error('blocked'); store.set(k, String(v)) },
    removeItem(k) { if (storageBlocked) throw new Error('blocked'); store.delete(k) },
  }
  env.window = {
    location,
    localStorage: storage,
    addEventListener(type, f) { (listeners[type] ??= []).push(f) },
    removeEventListener(type, f) { listeners[type] = (listeners[type] ?? []).filter((x) => x !== f) },
    dispatchEvent(ev) {
      let prevented = false
      ev.preventDefault = () => { prevented = true }
      for (const f of listeners[ev.type] ?? []) f(ev)
      return !(ev.cancelable && prevented)
    },
  }
  env.document = {
    addEventListener(type, f) { (listeners[type] ??= []).push(f) },
    get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
    set cookie(line) {
      cookieWrites.push(line)
      const [pair, ...attrs] = line.split(';').map((s) => s.trim())
      const eq = pair.indexOf('=')
      const name = pair.slice(0, eq)
      if (attrs.includes('Max-Age=0')) jar.delete(name)
      else jar.set(name, pair.slice(eq + 1))
    },
    head: { appendChild(el) { scripts.push(el) } },
    createElement(tag) {
      const el = { tag, src: '', async: false, on: {} }
      el.addEventListener = (type, f) => { el.on[type] = f }
      return el
    },
  }
  env.fetch = async (url) => {
    fetched.push(String(url))
    for (const [prefix, answer] of Object.entries(fetchMap)) {
      if (String(url).startsWith(prefix)) {
        const body = typeof answer === 'function' ? answer(String(url)) : answer
        return { ok: body !== null, status: body === null ? 404 : 200, json: async () => body }
      }
    }
    return { ok: false, status: 404, json: async () => ({}) }
  }
  return env
}

class FakeCustomEvent {
  constructor(type, init = {}) {
    this.type = type
    this.detail = init.detail
    this.cancelable = !!init.cancelable
  }
}

function use(env) {
  globalThis.window = env.window
  globalThis.document = env.document
  globalThis.fetch = env.fetch
  globalThis.CustomEvent = FakeCustomEvent
}

let copies = 0
async function loadClient(env) {
  use(env)
  const src = MK.MARKETING_FILES['lib/marketing-client.ts']
    .replace("from '@/lib/consent'", `from '${fileUrl('consent.ts')}'`)
    .replace("from '@/lib/marketing'", `from '${fileUrl('marketing.ts')}'`)
    .replace("import('@/data/products')", `import('${fileUrl('products.ts')}')`)
  assert.ok(!src.includes("'@/"), 'every import is replaced')
  const name = `marketing-client-${++copies}.ts`
  writeFileSync(join(dir, name), src)
  return import(fileUrl(name))
}

async function loadInstrumentation(env, stubName) {
  use(env)
  const stub = `stub-${++copies}.ts`
  writeFileSync(join(dir, stub), `globalThis.__pixels = (globalThis.__pixels ?? 0) + 1
export async function startMarketing() { globalThis.__started = (globalThis.__started ?? 0) + 1 }
export function onNavigate(url) { (globalThis.__navigated ??= []).push(url) }
`)
  const src = T.ATTRIBUTION_FILES['instrumentation-client.ts']
    .replace("'@/lib/attribution'", `'${fileUrl('attribution.ts')}'`)
    .replace("'@/lib/consent'", `'${fileUrl('consent.ts')}'`)
    .replaceAll("import('@/lib/marketing-client')", `import('${fileUrl(stubName ?? stub)}')`)
  assert.ok(!src.includes("'@/"), 'every import is replaced')
  const name = `instrumentation-${++copies}.ts`
  writeFileSync(join(dir, name), src)
  return import(fileUrl(name))
}

const tick = () => new Promise((r) => setTimeout(r, 0))
async function settle(n = 6) { for (let i = 0; i < n; i++) await tick() }
// A dynamic import of a new file takes real I/O: wait for it (or give up after a while).
async function until(check, ms = 3000) {
  const end = Date.now() + ms
  while (!check() && Date.now() < end) await new Promise((r) => setTimeout(r, 10))
  return check()
}

const yesAll = () => C.encodeConsent({ analytics: true, marketing: true }, 1796640000)
const onlyAnalytics = () => C.encodeConsent({ analytics: true, marketing: false }, 1796640000)

// ─── Consent ─────────────────────────────────────────────────────────────────────────────────

test('consent: the stored answer is read strictly; an old one-button yes covers only the ad link', () => {
  for (const nothing of [null, undefined, '', 'true', '{"v":1,"a":1,"m":1}', '{bad', '{"v":2,"a":1,"m":1,"x":"' + 'y'.repeat(400) + '"}']) {
    assert.deepEqual(C.parseConsent(nothing), { decided: false, analytics: false, marketing: false, legacyYes: false }, String(nothing))
  }
  for (const old of ['accepted', 'all', 'granted']) {
    const c = C.parseConsent(old)
    assert.equal(c.legacyYes, true)
    assert.equal(c.decided, false, 'the banner asks again')
    assert.equal(c.marketing || c.analytics, false, 'never an ad network')
    assert.equal(C.adLinkAllowed(c), true)
  }
  for (const no of ['declined', 'rejected', 'necessary', 'denied']) {
    assert.deepEqual(C.parseConsent(no), { decided: true, analytics: false, marketing: false, legacyYes: false })
  }
  const v2 = C.encodeConsent({ analytics: true, marketing: false }, 1796640000.7)
  assert.deepEqual(JSON.parse(v2), { v: 2, a: 1, m: 0, at: 1796640000 })
  assert.deepEqual(C.parseConsent(v2), { decided: true, analytics: true, marketing: false, legacyYes: false })
  assert.equal(C.adLinkAllowed(C.parseConsent(v2)), false, 'the ad link is marketing')
  assert.equal(C.adLinkAllowed(C.parseConsent(yesAll())), true)
})

test('consent: each category knows its cookies, on every parent domain', () => {
  const jar = '_ga=1; _ga_ABC=2; _gid=3; _fbp=4; _fbc=5; _ttp=6; ttcsid_X=7; _gcl_au=8; sid=9; udid=10; store_attribution=11; theme=dark'
  assert.deepEqual(C.cookiesOf('analytics', jar), ['_ga', '_ga_ABC', '_gid'])
  assert.deepEqual(C.cookiesOf('marketing', jar), ['_fbp', '_fbc', '_ttp', 'ttcsid_X', '_gcl_au', 'sid', 'udid', 'store_attribution'])
  assert.deepEqual(C.cookieDomains('www.shop.example.cz'), ['', 'www.shop.example.cz', 'shop.example.cz', 'example.cz'])
  assert.deepEqual(C.cookieDomains('localhost'), [''])
  assert.deepEqual(C.cookieDomains('127.0.0.1'), [''])
})

test('consent: saving "only necessary" deletes what it does not allow and tells the page', () => {
  const env = browser({ consent: yesAll(), cookies: { _ga: '1', _fbp: '2', store_attribution: '3', theme: 'dark' } })
  use(env)
  let seen = null
  env.window.addEventListener(C.CONSENT_EVENT, (e) => { seen = e.detail })
  C.saveConsent({ analytics: false, marketing: false })
  assert.deepEqual(C.parseConsent(env.store.get('cookie-consent')), { decided: true, analytics: false, marketing: false, legacyYes: false })
  assert.deepEqual([...env.jar.keys()], ['theme'], 'tool cookies gone, the store’s own stay')
  assert.ok(env.cookieWrites.some((l) => l === '_fbp=; Path=/; Max-Age=0; Domain=example.cz'), 'also on the parent domain')
  assert.deepEqual(seen, { before: { analytics: true, marketing: true }, after: { analytics: false, marketing: false } })
})

test('consent: with storage blocked the answer lasts for the page', async () => {
  // A page of its own: the answer kept in memory must not leak into the other tests' pages.
  const name = `consent-${++copies}.ts`
  writeFileSync(join(dir, name), MK.MARKETING_FILES['lib/consent.ts'])
  const page = await import(fileUrl(name))
  const env = browser({ storageBlocked: true })
  use(env)
  assert.equal(page.readConsent().marketing, false)
  page.saveConsent({ analytics: true, marketing: true })
  assert.equal(page.readConsent().marketing, true)
})

test('consent: "Cookie settings" opens the banner, or forgets the answer when no banner listens', () => {
  const env = browser({ consent: yesAll() })
  use(env)
  let opened = 0
  const handler = (e) => { opened++; e.preventDefault() }
  env.window.addEventListener(C.CONSENT_OPEN_EVENT, handler)
  C.openConsentSettings()
  assert.equal(opened, 1)
  assert.equal(env.reloads, 0)
  assert.ok(env.store.has('cookie-consent'))
  env.window.removeEventListener(C.CONSENT_OPEN_EVENT, handler)
  C.openConsentSettings()
  assert.equal(env.reloads, 1)
  assert.equal(env.store.has('cookie-consent'), false)
})

// ─── Nothing before consent: instrumentation-client fetches the pixels only when allowed ────────

test('no answer, "only necessary" or an old one-button yes: the pixel code is never fetched', async () => {
  for (const consent of [null, 'accepted', C.encodeConsent({ analytics: false, marketing: false }, 1)]) {
    globalThis.__pixels = 0
    const env = browser({ consent })
    await loadInstrumentation(env)
    await until(() => globalThis.__pixels > 0, 300)
    assert.equal(globalThis.__pixels, 0, String(consent))
    assert.equal(env.scripts.length, 0)
  }
})

test('a yes fetches the pixel code at once or when it is given, and page changes reach it', async () => {
  globalThis.__pixels = 0
  globalThis.__started = 0
  globalThis.__navigated = []
  const env = browser({ consent: onlyAnalytics() })
  const mod = await loadInstrumentation(env)
  assert.ok(await until(() => globalThis.__started === 1), 'started at once')
  assert.equal(globalThis.__pixels, 1)
  mod.onRouterTransitionStart('/products/blue-mug', 'push')
  assert.ok(await until(() => globalThis.__navigated.length === 1))
  assert.deepEqual(globalThis.__navigated, ['/products/blue-mug'])

  globalThis.__pixels = 0
  globalThis.__started = 0
  const later = browser()
  await loadInstrumentation(later)
  await settle()
  assert.equal(globalThis.__pixels, 0)
  use(later)
  C.saveConsent({ analytics: false, marketing: true })
  assert.ok(await until(() => globalThis.__started >= 1), 'fetched after the banner answer')
  assert.equal(globalThis.__pixels, 1)
})

// ─── The networks in the browser ────────────────────────────────────────────────────────────

const CONFIG = { meta: '123456789012345', tiktok: 'C4ABCDEF1234567890AB', ga4: 'G-AB12CD34EF', googleAds: 'AW-123456789', googleAdsLabel: 'AbC-D_efG12', sklik: 'semid-42', currency: 'CZK', vatRate: 21 }
const ORDER = {
  orderNumber: '2026-0042', orderId: '0f8fad5b-d9cb-469f-a165-70867728950e', method: 'stripe', amount: 1088, currency: 'CZK',
  subtotal: 998, shipping: 90, state: 'paid',
  items: [{ id: 'mug-01', name: 'Blue mug', price: 249, quantity: 2 }, { id: 'Čajová konvice / velká (1,5 l) — limitovaná edice 2026', name: 'Konvice', price: 500, quantity: 1 }],
}

function srcs(env) { return env.scripts.map((s) => s.src) }

test('accept all: every network starts with its own base code and counts the page', async () => {
  const env = browser({ consent: yesAll(), fetchMap: { '/api/marketing': CONFIG } })
  const client = await loadClient(env)
  await client.startMarketing()
  const loaded = srcs(env)
  assert.ok(loaded.includes('https://connect.facebook.net/en_US/fbevents.js'))
  assert.ok(loaded.includes('https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=C4ABCDEF1234567890AB&lib=ttq'))
  assert.ok(loaded.includes('https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF'), 'one gtag for Analytics + Ads')
  assert.equal(loaded.filter((s) => s.includes('googletagmanager')).length, 1)
  assert.ok(loaded.includes('https://l.seznam.cz/sul.js?id=semid-42'))
  const w = env.window
  assert.deepEqual(w.fbq.queue.map((a) => [...a]), [['init', '123456789012345'], ['track', 'PageView']])
  assert.ok(w.ttq.some((c) => c[0] === 'page'))
  const layer = w.dataLayer.map((a) => [...a])
  assert.deepEqual(layer[0], ['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }])
  assert.ok(layer.some((a) => a[0] === 'consent' && a[1] === 'update' && a[2].ad_storage === 'granted' && a[2].analytics_storage === 'granted'))
  assert.ok(layer.some((a) => a[0] === 'config' && a[1] === 'G-AB12CD34EF'))
  assert.ok(layer.some((a) => a[0] === 'config' && a[1] === 'AW-123456789'))
  // Sklik's queue waits for its script, then runs in order.
  const sem = []
  w.SEM = (...args) => sem.push(args)
  env.scripts.find((s) => s.src.includes('sul.js')).on.load()
  assert.equal(sem[0][0], 'updateConsent')
  assert.deepEqual(sem[1], ['track', 'PageView'])
})

test('analytics only: Google Analytics alone, with ads storage denied', async () => {
  const env = browser({ consent: onlyAnalytics(), fetchMap: { '/api/marketing': CONFIG } })
  const client = await loadClient(env)
  await client.startMarketing()
  assert.deepEqual(srcs(env), ['https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF'])
  const update = env.window.dataLayer.map((a) => [...a]).find((a) => a[0] === 'consent' && a[1] === 'update')
  assert.equal(update[2].analytics_storage, 'granted')
  assert.equal(update[2].ad_storage, 'denied')
  assert.equal(env.window.fbq, undefined)
})

test('no network set up: nothing loads even with a yes', async () => {
  const env = browser({ consent: yesAll(), fetchMap: { '/api/marketing': {} } })
  const client = await loadClient(env)
  await client.startMarketing()
  assert.equal(env.scripts.length, 0)
})

test('product page, add to cart and the cart page send their events with the feed ids', async () => {
  const env = browser({ path: '/products/blue-mug', consent: yesAll(), fetchMap: { '/api/marketing': CONFIG } })
  const client = await loadClient(env)
  await client.startMarketing()
  const viewContent = env.window.fbq.queue.map((a) => [...a]).find((a) => a[1] === 'ViewContent')
  assert.deepEqual(viewContent[2].content_ids, ['mug-01'])
  assert.equal(viewContent[2].value, 249)
  assert.equal(viewContent[2].currency, 'CZK')

  env.window.dispatchEvent({ type: 'store:add-to-cart', detail: { id: 'mug-01', name: 'Blue mug', price: 249, quantity: 2 } })
  await settle()
  const add = env.window.fbq.queue.map((a) => [...a]).find((a) => a[1] === 'AddToCart')
  assert.equal(add[2].value, 498)

  env.store.set('store-cart', JSON.stringify([{ product: { id: 'mug-01', name: 'Blue mug', price: 249 }, quantity: 2 }]))
  env.window.location.pathname = '/cart'
  client.onNavigate('/cart')
  await settle(10)
  const checkout = env.window.dataLayer.map((a) => [...a]).find((a) => a[0] === 'event' && a[1] === 'begin_checkout')
  assert.equal(checkout[2].value, 498)
  assert.equal(checkout[2].items[0].item_id, 'mug-01')
})

test('the thank-you page: the purchase comes from the verified order, once per network', async () => {
  const search = `?session_id=cs_test_1&order=2026-0042&orderId=${ORDER.orderId}&t=tok_abcdefghijklmnop`
  const env = browser({ path: '/success', search, consent: yesAll(), fetchMap: { '/api/marketing': CONFIG, '/api/order-status': ORDER } })
  const client = await loadClient(env)
  await client.startMarketing()
  assert.ok(env.fetched.some((u) => u.startsWith('/api/order-status?') && u.includes('t=tok_abcdefghijklmnop') && u.includes('order=2026-0042')))
  const purchase = env.window.fbq.queue.map((a) => [...a]).find((a) => a[1] === 'Purchase')
  assert.equal(purchase[2].value, 998, 'products incl. VAT, without shipping')
  assert.deepEqual(purchase[3], { eventID: `order-${ORDER.orderId}` })
  const ga = env.window.dataLayer.map((a) => [...a])
  const gaPurchase = ga.find((a) => a[0] === 'event' && a[1] === 'purchase')
  assert.equal(gaPurchase[2].transaction_id, '2026-0042')
  assert.equal(gaPurchase[2].shipping, 90)
  const conversion = ga.find((a) => a[0] === 'event' && a[1] === 'conversion')
  assert.equal(conversion[2].send_to, 'AW-123456789/AbC-D_efG12')
  // The order's token never reaches what Google records as the page.
  for (const cfg of ga.filter((a) => a[0] === 'config')) {
    assert.doesNotMatch(cfg[2].page_location, /tok_|orderId|session_id/)
    assert.match(cfg[2].page_location, /order=2026-0042/)
  }
  assert.ok(env.window.ttq.some((c) => c[0] === 'track' && c[1] === 'Purchase'))
  const sent = JSON.parse(env.store.get('store-marketing-sent'))
  assert.deepEqual(sent.sort(), ['googleAds', 'ga4', 'meta', 'sklik', 'tiktok'].map((n) => `${ORDER.orderId}:${n}`).sort())

  // Coming back to the page (a reload) sends nothing again.
  const again = browser({ path: '/success', search, consent: yesAll(), fetchMap: { '/api/marketing': CONFIG, '/api/order-status': ORDER } })
  again.store.set('store-marketing-sent', env.store.get('store-marketing-sent'))
  const client2 = await loadClient(again)
  await client2.startMarketing()
  assert.equal(again.window.fbq.queue.map((a) => [...a]).some((a) => a[1] === 'Purchase'), false)
})

test('the thank-you page sends nothing for a void order or without a token', async () => {
  for (const [search, status] of [
    [`?order=2026-0042&orderId=${ORDER.orderId}&t=tok_abcdefghijklmnop`, { ...ORDER, state: 'void' }],
    ['?order=2026-0042&method=dobirka', ORDER],
  ]) {
    const env = browser({ path: '/success', search, consent: yesAll(), fetchMap: { '/api/marketing': CONFIG, '/api/order-status': status } })
    const client = await loadClient(env)
    await client.startMarketing()
    assert.equal(env.window.fbq.queue.map((a) => [...a]).some((a) => a[1] === 'Purchase'), false, search)
  }
})

test('taking a network back reloads the page without it', async () => {
  const env = browser({ consent: yesAll(), fetchMap: { '/api/marketing': CONFIG } })
  const client = await loadClient(env)
  await client.startMarketing()
  assert.equal(env.reloads, 0)
  env.store.set('cookie-consent', onlyAnalytics())
  await client.startMarketing()
  assert.equal(env.reloads, 1, 'Meta cannot be unloaded: the page starts again')
})

// ─── The pure core ──────────────────────────────────────────────────────────────────────────

test('core: the served config is checked again', () => {
  assert.equal(M.cleanMarketingConfig(null), null)
  assert.equal(M.cleanMarketingConfig({ currency: 'CZK' }), null, 'no network → null')
  const cfg = M.cleanMarketingConfig({ meta: '12345', tiktok: 'c4abcdef1234567890ab', ga4: 'g-ab12cd34ef', googleAdsLabel: 'Lbl_1234', sklik: 'x"><script>', currency: 'czk', vatRate: 250 })
  assert.deepEqual(cfg, { currency: 'CZK', vatRate: 0, tiktok: 'C4ABCDEF1234567890AB', ga4: 'G-AB12CD34EF' })
  assert.equal(M.cleanMarketingConfig({ googleAds: 'AW-123456789', googleAdsLabel: 'Lbl_1234', currency: 'EUR', vatRate: 21 }).googleAdsLabel, 'Lbl_1234')
})

test('core: the same id rules on the platform and in the store', () => {
  for (const key of P.MARKETING_KEYS) {
    assert.equal(P.ID_PATTERNS[key].source, M.ID_PATTERNS[key].source, key)
    assert.equal(P.ID_PATTERNS[key].flags, M.ID_PATTERNS[key].flags, key)
  }
})

test('core: product ids are the ids of the product feeds', () => {
  const ids = ['mug-01', 'x'.repeat(60), 'Čajová konvice / velká (1,5 l) — limitovaná edice 2026', 'a b', 'A_B-1']
  for (const id of ids) {
    assert.equal(M.idFor('sklik', id), FEEDS.feedId(id, 36, true), id)
    assert.equal(M.idFor('ga4', id), FEEDS.feedId(id, 50, false), id)
    assert.equal(M.idFor('meta', id), FEEDS.feedId(id, 100, false), id)
  }
  assert.match(M.idFor('sklik', ids[2]), /^[A-Za-z0-9_-]{1,36}$/)
})

test('core: consent decides the network; Google Analytics is analytics, the rest marketing', () => {
  const cfg = M.cleanMarketingConfig(CONFIG)
  assert.deepEqual(M.allowedNetworks(cfg, { analytics: true, marketing: false }), ['ga4'])
  assert.deepEqual(M.allowedNetworks(cfg, { analytics: false, marketing: true }), ['meta', 'tiktok', 'googleAds', 'sklik'])
  assert.deepEqual(M.allowedNetworks(cfg, { analytics: false, marketing: false }), [])
})

test('core: a purchase per network — values, dedup keys, Sklik in CZK without VAT', () => {
  const cfg = M.cleanMarketingConfig(CONFIG)
  const ev = M.purchaseFromStatus(ORDER)
  assert.equal(ev.kind, 'purchase')
  assert.equal(ev.value, 998)
  const [tiktok] = M.tiktokCalls(ev, cfg)
  assert.deepEqual(tiktok[3], { event_id: `order-${ORDER.orderId}` })
  const [sem] = M.semCalls(ev, cfg)
  assert.equal(sem[2].value, 824.79, '998 / 1.21')
  assert.equal(sem[2].value_tax, 173.21)
  assert.equal(sem[2].delivery_price, 90)
  assert.equal(sem[2].order_id, '2026-0042')
  assert.match(sem[2].contents[1].id, /^[A-Za-z0-9_-]{1,36}$/)
  // Other currencies: no Sklik purchase; no currency at all: no purchase anywhere.
  assert.deepEqual(M.semCalls(ev, { ...cfg, currency: 'EUR' }), [])
  const none = { ...cfg, currency: '' }
  assert.deepEqual(M.metaCalls(ev, none), [])
  assert.deepEqual(M.tiktokCalls(ev, none), [])
  assert.deepEqual(M.gtagCalls(ev, none, { ga4: true, ads: true }), [])
  // Ads without a label: no conversion event, Analytics still gets the purchase.
  const noLabel = M.gtagCalls(ev, { ...cfg, googleAdsLabel: undefined }, { ga4: true, ads: true })
  assert.deepEqual(noLabel.map((c) => c[1]), ['purchase'])
})

test('core: what the verified order means for the purchase event', () => {
  assert.equal(M.purchaseFromStatus({ ...ORDER, state: 'pending' }), 'wait')
  assert.equal(M.purchaseFromStatus({ ...ORDER, state: 'void' }), null)
  assert.equal(M.purchaseFromStatus({ ...ORDER, state: '' }), null)
  assert.equal(M.purchaseFromStatus({ ...ORDER, subtotal: 0, items: [] }), null)
  assert.equal(M.purchaseFromStatus({ ...ORDER, orderId: 'x', orderNumber: '<b>' }), null)
  assert.equal(M.purchaseFromStatus({ ...ORDER, state: 'placed' }).value, 998)
  assert.equal(M.productSlugOf('/products/blue-mug'), 'blue-mug')
  assert.equal(M.productSlugOf('/products/a%20b/'), 'a b')
  assert.equal(M.productSlugOf('/products'), null)
  assert.equal(M.netOfVat(121, 21), 100)
  assert.equal(M.netOfVat(121, 0), 121)
})

// ─── Order state (platform) ─────────────────────────────────────────────────────────────────

test('order state for the purchase event follows the rule Qads counts ad orders by', () => {
  const s = (payment_status, payment_method, status = 'pending') => AM.orderState({ payment_status, payment_method, status })
  assert.equal(s('paid', 'stripe', 'paid'), 'paid')
  assert.equal(s('pending', 'dobirka'), 'placed')
  assert.equal(s('pending', 'prevod'), 'placed')
  assert.equal(s('pending', 'stripe'), 'pending')
  assert.equal(s('pending', 'comgate'), 'pending')
  for (const ps of ['test_paid', 'failed', 'refunded', 'cancelled']) assert.equal(s(ps, 'stripe'), 'void', ps)
  assert.equal(s('paid', 'stripe', 'refunded'), 'void')
  assert.equal(s('pending', 'dobirka', 'cancelled'), 'void')
  for (const ps of ['paid', 'pending', 'test_paid', 'failed']) {
    for (const pm of ['stripe', 'dobirka', 'prevod']) {
      const st = s(ps, pm)
      assert.equal(st === 'paid' || st === 'placed', AM.countsAsOrder({ payment_status: ps, payment_method: pm, status: 'pending' }), `${ps}/${pm}`)
    }
  }
})

test('every checkout puts the order token in its thank-you link; non-bank tokens live a day', () => {
  const route = read('../app/api/store/checkout/route.ts')
  assert.match(route, /const statusToken = await attachPublicToken\(orderId\)/)
  assert.match(route, /success_url: `\$\{storeBase\}\/success\?session_id=\{CHECKOUT_SESSION_ID\}&\$\{successQuery\(\)\}`/)
  assert.match(route, /returnUrl: `\$\{storeBase\}\/success\?\$\{successQuery\(\)\}`/)
  assert.match(route, /successQuery\(\{ method: 'dobirka' \}\)/)
  assert.match(route, /successQuery\(\{ method: 'prevod' \}\)/)
  const status = read('../app/api/store/order-status/route.ts')
  assert.match(status, /order\.payment_method === 'prevod' \? TOKEN_TTL_DAYS : TOKEN_TTL_DAYS_PAID_ONLINE/)
  assert.match(status, /state: orderState\(order\)/)
  assert.doesNotMatch(status, /customer_(email|name|phone)|shipping_address/, 'nothing about the shopper')
})

// ─── Platform settings ──────────────────────────────────────────────────────────────────────

test('platform: ids come out of the networks’ pasted code', () => {
  const metaCode = `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){};}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '123456789012345');
fbq('track', 'PageView');</script><noscript><img height="1" width="1" src="https://www.facebook.com/tr?id=123456789012345&ev=PageView&noscript=1"/></noscript>`
  assert.equal(P.extractIds(metaCode).meta, '123456789012345')
  const tiktokCode = `!function (w, d, t) { w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[]; ttq.load('c4abcdef1234567890ab'); ttq.page(); }(window, document, 'ttq');`
  assert.equal(P.extractIds(tiktokCode).tiktok, 'C4ABCDEF1234567890AB')
  const gtagCode = `<script async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script><script>gtag('config', 'G-AB12CD34EF');</script>
<script>gtag('event', 'conversion', { 'send_to': 'AW-123456789/AbC-D_efG12', 'value': 1.0, 'currency': 'CZK' });</script>`
  assert.deepEqual(P.extractIds(gtagCode), { ga4: 'G-AB12CD34EF', googleAds: 'AW-123456789', googleAdsLabel: 'AbC-D_efG12' })
  assert.equal(P.extractIds('<script src="https://l.seznam.cz/sul.js?id=abc-123"></script>').sklik, 'abc-123')
})

test('platform: a save is checked field by field; nothing invalid is stored', () => {
  const ok = P.cleanSettings({ meta: ' 123456789012345 ', googleAds: 'AW-123456789/AbC-D_efG12', tiktok: '', sklik: null })
  assert.deepEqual(ok, { settings: { meta: '123456789012345', googleAds: 'AW-123456789', googleAdsLabel: 'AbC-D_efG12' }, errors: {} })
  const bad = P.cleanSettings({ meta: 'abc', ga4: 'UA-1234-1', googleAdsLabel: 'Lbl_1234' })
  assert.deepEqual(Object.keys(bad.errors).sort(), ['ga4', 'googleAds', 'meta'])
  assert.deepEqual(P.readSettings({ meta: '1', googleAdsLabel: 'Lbl_1234', ga4: 'G-AB12CD34EF', x: 'y' }), { ga4: 'G-AB12CD34EF' })
  assert.deepEqual(P.storeConfig({ ga4: 'G-AB12CD34EF' }, { vatRegistered: true }), { ga4: 'G-AB12CD34EF', vatRate: 21 })
  assert.equal(P.storeConfig({}, null).vatRate, 0)
  assert.equal(P.needsUpdate(9), true)
  assert.equal(P.needsUpdate(10), false)
  assert.equal(P.needsUpdate(null), false)
})

test('platform: the privacy and cookie policies name exactly what is switched on', () => {
  const b = { name: 'Clay & Co', email: 'hi@clay.example' }
  const none = LE.generateCookiesEn(b, [])
  const text = (page) => page.sections.flatMap((s) => s.body).join('\n')
  assert.doesNotMatch(text(none), /Meta|TikTok|Sklik/)
  assert.doesNotMatch(text(LE.generatePrivacyEn(b, [])), /jointly responsible/)
  const tools = P.toolsInUse({ meta: '123456789012345', ga4: 'G-AB12CD34EF', sklik: 'abc' })
  assert.deepEqual(tools.map((t) => t.name), ['Google Analytics', 'Meta Pixel', 'Sklik (Seznam event measurement)'])
  const cookies = text(LE.generateCookiesEn(b, tools))
  assert.match(cookies, /Google Analytics \(Google Ireland Limited\)/)
  assert.match(cookies, /Meta Pixel \(Meta Platforms Ireland Limited\).*_fbp/)
  assert.match(cookies, /Cookie settings button/)
  assert.match(text(LE.generatePrivacyEn(b, tools)), /Meta Pixel \(Meta Platforms Ireland Limited\)/)
  // Since scaffold 11 the store's pages come from lib/store-legal in the visitor's language (§13zh);
  // the networks reach every page through the same context (checked per language in store-i18n.test.mjs).
  const legal = read('../app/api/store/legal/route.ts')
  assert.match(legal, /storeLegalPage\(page, lang, \{ b: merchant, p: payments, s: shipping, tools, langs: offered \}\)/)
  assert.match(legal, /toolsInUse\(/)
})

test('platform: the Studio panel and its API', () => {
  const api = read('../app/api/projects/[id]/marketing/route.ts')
  assert.match(api, /getOwnedProject/)
  assert.match(api, /cleanSettings\(body\)/)
  assert.match(api, /status: 400/)
  const store = read('../app/api/store/marketing/route.ts')
  assert.match(store, /\.select\('marketing_json, merchant_json'\)/, 'reads no secret column')
  assert.match(store, /NextResponse\.json\(cfg, \{ headers: HEADERS \}\)/, 'answers only storeConfig: public ids + VAT')
  const studio = read('../app/(app)/project/[id]/StudioClient.tsx')
  assert.match(studio, /\{ id: 'tracking', label: 'Ads & tracking' \}/)
  assert.match(studio, /tab === 'tracking'/)
  const panel = read('../app/(app)/project/[id]/MarketingPanel.tsx')
  assert.doesNotMatch(panel, /#[0-9a-fA-F]{3,8}\b/, 'tokens only')
  assert.match(read('../supabase/migration-store-marketing.sql'), /add column if not exists marketing_json jsonb/i)
})

// ─── The scaffold ───────────────────────────────────────────────────────────────────────────

test('scaffold 10: every consent + pixel file is locked, generated and wins over an AI copy', () => {
  assert.ok(B.SCAFFOLD_VERSION >= 10)
  assert.equal(P.MARKETING_SCAFFOLD_VERSION, 10)
  const built = new Map(B.buildStoreFiles(Object.fromEntries(Object.keys(MK.MARKETING_FILES).map((p) => [p, 'export const hijack = 1\n']))).map((f) => [f.path, f.content]))
  for (const [path, src] of Object.entries(MK.MARKETING_FILES)) {
    assert.ok(B.PLATFORM_LOCKED_FILES.has(path), path)
    assert.ok(B.rejectAiStoreFile(path, 'export const x = 1\n'), `${path} is not AI-writable`)
    assert.equal(built.get(path), src, path)
  }
  assert.equal(built.get('components/layout/CookieConsent.tsx'), MK.COOKIE_BANNER)
})

test('scaffold: the sources are safe as String.raw and white-label', () => {
  for (const src of [...Object.values(MK.MARKETING_FILES), MK.COOKIE_BANNER]) {
    // QUANTE_PROJECT_ID is the hosting contract's env name (set at deploy, like every locked proxy's).
    assert.doesNotMatch(src.replace(/QUANTE_PROJECT_ID/g, ''), /quante|qads|assetra|higgsfield/i)
    assert.ok(!src.includes('`'), 'no backtick')
    assert.ok(!src.includes('${'), 'no dollar-brace')
  }
  assert.doesNotMatch(MK.MARKETING_FILES['lib/marketing.ts'], /^import /m, 'the core has no imports')
  assert.doesNotMatch(MK.MARKETING_FILES['lib/consent.ts'], /^import /m, 'consent has no imports')
})

test('scaffold: an AI cookie banner must save through saveConsent()', () => {
  const good = `'use client'
import { saveConsent } from '@/lib/consent'
export function CookieConsent() {
  return <div><button onClick={() => saveConsent({ analytics: false, marketing: false })}>Only necessary</button><button onClick={() => saveConsent({ analytics: true, marketing: true })}>Accept all</button></div>
}
`
  assert.equal(B.rejectAiStoreFile('components/layout/CookieConsent.tsx', good), null)
  const old = `'use client'
export function CookieConsent() {
  return <button onClick={() => localStorage.setItem('cookie-consent', 'accepted')}>OK</button>
}
`
  assert.match(B.rejectAiStoreFile('components/layout/CookieConsent.tsx', old), /saveConsent/)
  const both = good.replace("saveConsent({ analytics: true, marketing: true })", "localStorage.setItem('cookie-consent', 'accepted')")
  assert.match(B.rejectAiStoreFile('components/layout/CookieConsent.tsx', both), /must not store the answer itself/)
  // An old AI banner stored before scaffold 10 is dropped at the next build: the default comes back.
  const rebuilt = new Map(B.buildStoreFiles({ 'components/layout/CookieConsent.tsx': old }).map((f) => [f.path, f.content]))
  assert.equal(rebuilt.get('components/layout/CookieConsent.tsx'), MK.COOKIE_BANNER)
})

test('scaffold: the banner, the cart, the legal page and the order proxy do their part', () => {
  const files = new Map(B.buildStoreFiles({}).map((f) => [f.path, f.content]))
  const banner = files.get('components/layout/CookieConsent.tsx')
  for (const key of ['acceptAll', 'onlyNecessary', 'customize', 'saveChoices']) assert.match(banner, new RegExp(`t\\('${key}'\\)`))
  assert.match(banner, /role="switch"/)
  assert.doesNotMatch(banner, /useState\(true\)/, 'nothing pre-ticked')
  const i18n = files.get('lib/i18n.ts')
  for (const [en, cs] of [['Accept all', 'Přijmout vše'], ['Only necessary', 'Jen nezbytné'], ['Cookie settings', 'Nastavení cookies']]) {
    assert.ok(i18n.includes(JSON.stringify(en)) && i18n.includes(JSON.stringify(cs)), en)
  }
  assert.match(files.get('lib/store/cart.tsx'), /new CustomEvent\('store:add-to-cart'/)
  const legal = files.get('components/legal/LegalPageView.tsx')
  assert.match(legal, /page === 'cookies' && <ConsentSettingsButton \/>/)
  const proxy = files.get('app/api/order-status/route.ts')
  assert.match(proxy, /state: d\.state === 'paid' \|\| d\.state === 'placed'/)
  assert.doesNotMatch(proxy, /email|address/i)
  const instr = files.get('instrumentation-client.ts')
  assert.match(instr, /import\('@\/lib\/marketing-client'\)/)
  assert.doesNotMatch(instr, /^import .*marketing-client/m, 'the pixel code is never in the first bundle')
  const route = files.get('app/api/marketing/route.ts')
  assert.match(route, /process\.env\.META_PIXEL_ID/)
  assert.match(read('../lib/claude.ts'), /saveConsent\(\{ analytics, marketing \}\) from '@\/lib\/consent'/)
})
