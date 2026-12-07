// Which ad link brought a store order (CLAUDE.md §13zd, 2026-12-07): the store keeps the ad link's
// utm_* + click ids in a first-party cookie only after cookie consent (scaffold 8,
// lib/store-template/attribution.ts), the checkout proxy sends them with the order, the platform
// cleans them again (lib/attribution/model.ts) and Qads counts an ad's orders by utm_id
// (lib/qads/ad-link.ts).
// Usage: node --test __tests__/order-attribution.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const T = await import('../lib/store-template/attribution.ts')
const MK = await import('../lib/store-template/marketing.ts')
const B = await import('../lib/store-template/build.ts')
const M = await import('../lib/attribution/model.ts')
const L = await import('../lib/qads/ad-link.ts')
const G = await import('../lib/grideet/model.ts')

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

// The store's own core, exactly as generated.
const dir = mkdtempSync(join(tmpdir(), 'attribution-'))
writeFileSync(join(dir, 'attribution.ts'), T.ATTRIBUTION_FILES['lib/attribution.ts'])
// Scaffold 10: the ad link reads the visitor's answer through lib/consent.ts.
writeFileSync(join(dir, 'consent.ts'), MK.MARKETING_FILES['lib/consent.ts'])
const S = await import(pathToFileURL(join(dir, 'attribution.ts')).href)

// ─── The store core ─────────────────────────────────────────────────────────────────────────

test('an ad link’s parameters are read, anything else is ignored', () => {
  const a = S.attributionFromSearch('?utm_source=facebook&utm_medium=paid_social&utm_id=1a2b3c4d-5e6f7a8b&fbclid=IwAR0abc&color=red&email=x@y.cz', 1796640000.7)
  assert.deepEqual(a, { utm_source: 'facebook', utm_medium: 'paid_social', utm_id: '1a2b3c4d-5e6f7a8b', fbclid: 'IwAR0abc', at: 1796640000 })
  assert.equal(S.attributionFromSearch('?color=red', 1796640000), null, 'a visit without ad parameters is not a click')
  assert.equal(S.attributionFromSearch('', 1796640000), null)
  assert.equal(S.attributionFromSearch('?utm_source=%20%20', 1796640000), null, 'blank values do not count')
})

test('values are cleaned and capped; the cookie always fits', () => {
  const a = S.cleanAttribution({ utm_campaign: 'a\u0000b\nc', utm_term: 'x'.repeat(500), at: 'nope', evil: '<script>' })
  assert.equal(a.utm_campaign, 'a b c')
  assert.equal(a.utm_term.length, 200)
  assert.equal(a.at, undefined)
  assert.equal(a.evil, undefined)
  assert.equal(S.cleanAttribution(null), null)
  assert.equal(S.cleanAttribution(['utm_source']), null)
  // Every parameter at its longest, full of characters that grow when encoded: still one cookie.
  const fat = Object.fromEntries(S.ATTRIBUTION_PARAMS.map((k) => [k, 'ž"'.repeat(150)]))
  const value = S.encodeAttribution(S.cleanAttribution(fat))
  assert.ok(value.length > 0 && value.length <= 3000, `cookie value ${value.length} chars`)
  assert.doesNotMatch(value, /[\s;,"\\]/, 'only valid cookie characters')
})

test('cookie value, header and banner answer', () => {
  const a = { utm_source: 'tiktok', utm_campaign: 'qads-čaj; x=1', ttclid: 'E.C.P.abc', at: 1796640000 }
  const value = S.encodeAttribution(a)
  assert.deepEqual(S.decodeAttribution(value), a)
  assert.deepEqual(S.attributionFromCookieHeader(`a=1; store_attribution=${value}; b=2`), a)
  assert.equal(S.attributionFromCookieHeader('store_attribution=%7Bbroken'), null)
  assert.equal(S.attributionFromCookieHeader('other=1'), null)
  assert.equal(S.attributionFromCookieHeader(null), null)
  assert.equal(S.consentGiven('accepted'), true)
  assert.equal(S.consentGiven('all'), true)
  for (const no of [null, undefined, '', 'rejected', 'necessary', 'true']) assert.equal(S.consentGiven(no), false, String(no))
  assert.match(S.attributionCookie(a, true), /^store_attribution=[^;]+; Path=\/; SameSite=Lax; Max-Age=2592000; Secure$/)
  assert.equal(S.attributionCookie(null, false), 'store_attribution=; Path=/; SameSite=Lax; Max-Age=0')
})

test('the platform cleans with the same rules as the store', () => {
  assert.deepEqual([...M.ATTRIBUTION_PARAMS], [...S.ATTRIBUTION_PARAMS])
  const raw = { utm_source: ' google ', gclid: 'Cj0K', utm_term: 'y'.repeat(300), at: 1796640000, projectId: 'x' }
  assert.deepEqual(M.cleanAttribution(raw), S.cleanAttribution(raw))
  assert.equal(M.cleanAttribution('utm_source=google'), null)
})

// ─── The browser part: nothing on the device before consent ─────────────────────────────────

function browser({ search = '', consent = null, cookies = {} } = {}) {
  const jar = new Map(Object.entries(cookies))
  const listeners = {}
  const store = new Map(consent ? [['cookie-consent', consent]] : [])
  const env = {
    jar,
    store,
    fire: (type) => (listeners[type] ?? []).forEach((f) => f()),
    window: {
      location: { search, href: `https://shop.example${search ? '/' + search : '/'}`, protocol: 'https:' },
      localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
      addEventListener: (type, f) => { (listeners[type] ??= []).push(f) },
    },
    document: {
      addEventListener: (type, f) => { (listeners[type] ??= []).push(f) },
      get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
      set cookie(line) {
        const [pair, ...attrs] = line.split(';').map((s) => s.trim())
        const eq = pair.indexOf('=')
        const name = pair.slice(0, eq)
        if (attrs.includes('Max-Age=0')) jar.delete(name)
        else jar.set(name, pair.slice(eq + 1))
      },
    },
  }
  return env
}

let loads = 0
async function loadInstrumentation(env) {
  globalThis.window = env.window
  globalThis.document = env.document
  const src = T.ATTRIBUTION_FILES['instrumentation-client.ts']
    .replace("'@/lib/attribution'", `'${pathToFileURL(join(dir, 'attribution.ts')).href}'`)
    .replace("'@/lib/consent'", `'${pathToFileURL(join(dir, 'consent.ts')).href}'`)
  const file = join(dir, `instrumentation-${++loads}.ts`)
  writeFileSync(file, src)
  return import(pathToFileURL(file).href)
}

test('without consent the click stays in memory only, and an old cookie is deleted', async () => {
  const env = browser({ search: '?utm_source=facebook&utm_id=1a2b3c4d-5e6f7a8b', cookies: { store_attribution: 'old', keep: '1' } })
  const mod = await loadInstrumentation(env)
  assert.equal(env.jar.has('store_attribution'), false, 'deleted without consent')
  assert.equal(env.jar.get('keep'), '1', 'other cookies untouched')
  env.fire('pagehide')
  assert.equal(env.jar.has('store_attribution'), false)
  // The visitor accepts, then moves on in the store: now it is kept.
  env.store.set('cookie-consent', 'accepted')
  mod.onRouterTransitionStart('/cart', 'push')
  const kept = S.attributionFromCookieHeader(env.document.cookie)
  assert.equal(kept.utm_source, 'facebook')
  assert.equal(kept.utm_id, '1a2b3c4d-5e6f7a8b')
})

test('with consent an ad click is kept at once; a plain visit leaves it alone; the last ad click wins', async () => {
  const env = browser({ search: '?utm_source=tiktok&ttclid=abc', consent: 'accepted' })
  await loadInstrumentation(env)
  assert.equal(S.attributionFromCookieHeader(env.document.cookie).utm_source, 'tiktok')
  const before = env.jar.get('store_attribution')
  const plain = browser({ consent: 'accepted', cookies: { store_attribution: before } })
  const mod = await loadInstrumentation(plain)
  mod.onRouterTransitionStart('/products/x', 'push')
  assert.equal(plain.jar.get('store_attribution'), before, 'no ad parameters → nothing changes')
  mod.onRouterTransitionStart('/products/x?utm_source=google&gclid=Cj0', 'push')
  assert.equal(S.attributionFromCookieHeader(plain.document.cookie).utm_source, 'google')
})

test('consent given just before leaving the page is caught on pagehide', async () => {
  const env = browser({ search: '?utm_source=seznam&utm_id=1a2b3c4d-5e6f7a8b' })
  await loadInstrumentation(env)
  assert.equal(env.jar.has('store_attribution'), false)
  env.store.set('cookie-consent', 'accepted')
  env.fire('pagehide')
  assert.equal(S.attributionFromCookieHeader(env.document.cookie).utm_source, 'seznam')
})

// ─── The scaffold ───────────────────────────────────────────────────────────────────────────

test('scaffold 8: both files are locked, generated and win over an AI copy', () => {
  assert.ok(B.SCAFFOLD_VERSION >= 8)
  for (const path of ['lib/attribution.ts', 'instrumentation-client.ts']) {
    assert.ok(B.PLATFORM_LOCKED_FILES.has(path), path)
    assert.ok(B.rejectAiStoreFile(path, 'export const x = 1\n'), `${path} is not AI-writable`)
  }
  assert.equal(B.isAllowedStorePath('instrumentation-client.ts'), false)
  const built = new Map(B.buildStoreFiles({ 'lib/attribution.ts': 'export const hijack = 1\n' }).map((f) => [f.path, f.content]))
  assert.equal(built.get('lib/attribution.ts'), T.ATTRIBUTION_FILES['lib/attribution.ts'])
  assert.equal(built.get('instrumentation-client.ts'), T.ATTRIBUTION_FILES['instrumentation-client.ts'])
  // White-label: nothing in the store names the platform.
  for (const src of Object.values(T.ATTRIBUTION_FILES)) assert.doesNotMatch(src, /quante|qads|assetra/i)
})

test('the checkout proxy sends the cookie, never a body value, before the project id', () => {
  const proxy = new Map(B.buildStoreFiles({}).map((f) => [f.path, f.content])).get('app/api/checkout/route.ts')
  assert.match(proxy, /import \{ attributionFromCookieHeader \} from '@\/lib\/attribution'/)
  const body = proxy.slice(proxy.indexOf("'/api/store/checkout'"))
  const at = body.indexOf("attribution: attributionFromCookieHeader(request.headers.get('cookie'))")
  assert.ok(at > 0, 'attribution comes from the cookie header')
  assert.ok(at < body.indexOf('projectId,\n'), 'projectId stays last')
  assert.doesNotMatch(proxy, /body\.attribution/)
})

test('the cookie banner says it measures which ad brought the visitor (every language)', async () => {
  // Since scaffold 11 the store's fixed words come from lib/store-template/i18n-strings.ts (§13zh).
  const { STORE_STRINGS } = await import('../lib/store-template/i18n-strings.ts')
  const i18n = new Map(B.buildStoreFiles({}).map((f) => [f.path, f.content])).get('lib/i18n.ts')
  assert.match(STORE_STRINGS.en.cookieMessage, /^We use cookies.*which ads bring visitors/)
  assert.match(STORE_STRINGS.cs.cookieMessage, /^Cookies používáme.*které reklamy k nám přivádějí návštěvníky/)
  assert.match(STORE_STRINGS.en.cookieMarketingNote, /^Which ad brought you/)
  for (const lang of ['sk', 'de', 'fr']) assert.ok(STORE_STRINGS[lang].cookieMarketingNote.length > 40, lang)
  assert.ok(i18n.includes(JSON.stringify(STORE_STRINGS.cs.cookieMessage)), 'the store carries the words')
  assert.match(read('../lib/claude.ts'), /saveConsent\(\{ analytics, marketing \}\) from '@\/lib\/consent'/, 'the store model saves through the shared consent')
})

test('the platform stores the cleaned attribution and survives a missing column', () => {
  const route = read('../app/api/store/checkout/route.ts')
  assert.match(route, /const attribution = cleanAttribution\(body\.attribution\)/)
  assert.match(route, /\.\.\.\(attribution \? \{ attribution \} : \{\}\)/)
  assert.match(route, /missingAttributionColumn/)
  const sql = read('../supabase/migration-order-attribution.sql')
  assert.match(sql, /ADD COLUMN IF NOT EXISTS attribution jsonb/)
  assert.match(sql, /WHERE \(attribution->>'utm_id'\) IS NOT NULL/)
})

test('the stores’ cookie and privacy pages name the attribution cookie', () => {
  const cs = read('../lib/legal-templates.ts')
  const en = read('../lib/legal-templates-en.ts')
  assert.match(cs, /store_attribution \(30 dní\)/)
  assert.match(cs, /Měření, ze které reklamy objednávka přišla \| Souhlas s cookies/)
  assert.match(en, /store_attribution cookie remembers for 30 days/)
})

// ─── Qads links ─────────────────────────────────────────────────────────────────────────────

const GEN = '1a2b3c4d-1111-4222-8333-444455556666'
const ITEM = '5e6f7a8b-aaaa-4bbb-8ccc-ddddeeeeffff'
const ITEM2 = '99990000-aaaa-4bbb-8ccc-ddddeeeeffff'
const version = { id: ITEM, kind: 'video', format: '9:16', variantIdx: 0 }

test('a Qads link carries the network, the ad and the version', () => {
  const link = L.buildAdLink({ destination: 'https://shop.cz/products/branka?color=red&utm_source=old&fbclid=x#top', network: 'meta', generationId: GEN, version, productName: 'Branka Bez Cukru!' })
  const u = new URL(link)
  assert.equal(u.searchParams.get('color'), 'red', 'the page’s own parameters stay')
  assert.equal(u.searchParams.get('fbclid'), null, 'a copied click id is dropped')
  assert.equal(u.searchParams.get('utm_source'), 'facebook')
  assert.equal(u.searchParams.get('utm_medium'), 'paid_social')
  assert.equal(u.searchParams.get('utm_campaign'), 'qads-branka-bez-cukru')
  assert.equal(u.searchParams.get('utm_content'), 'video-9x16-v1')
  assert.equal(u.searchParams.get('utm_id'), '1a2b3c4d-5e6f7a8b')
  assert.equal(u.hash, '#top')
  assert.equal(L.buildAdLink({ destination: 'not a url', network: 'meta', generationId: GEN, version, productName: 'x' }), null)
  assert.equal(L.buildAdLink({ destination: 'javascript:alert(1)', network: 'meta', generationId: GEN, version, productName: 'x' }), null)
  assert.equal(L.buildAdLink({ destination: 'https://user:pw@shop.cz', network: 'meta', generationId: GEN, version, productName: 'x' }), null)
  assert.match(L.buildAdLink({ destination: 'shop.cz', network: 'sklik', generationId: GEN, version, productName: '' }), /^https:\/\/shop\.cz\/\?utm_source=seznam&utm_medium=cpc&utm_campaign=qads&/)
  assert.equal(L.explainAdLink(link).length, 5, 'every tag is explained')
})

test('every network’s medium is filed under paid traffic by GA4', () => {
  const paid = /^(.*cp.*|ppc|retargeting|paid.*)$/
  for (const id of L.AD_NETWORK_IDS) assert.match(L.AD_NETWORKS[id].medium, paid, id)
})

test('names, refs and content tags', () => {
  assert.equal(L.adCampaign('Čokoláda Šťastná – 70 %'), 'qads-cokolada-stastna-70')
  assert.equal(L.adCampaign('x'.repeat(80)).length, 'qads-'.length + 40)
  assert.equal(L.adCampaign('!!!'), 'qads')
  assert.equal(L.adContent({ kind: 'image', format: '4:5', variantIdx: 2 }), 'photo-4x5-v3')
  assert.equal(L.adRef(GEN, ITEM), '1a2b3c4d-5e6f7a8b')
  assert.deepEqual(L.parseAdRef('1A2B3C4D-5E6F7A8B'), { gen: '1a2b3c4d', item: '5e6f7a8b' })
  assert.deepEqual(L.parseAdRef('1a2b3c4d'), { gen: '1a2b3c4d', item: null })
  for (const bad of ['', 'spring-sale', '1a2b3c4d-', '1a2b3c4d-5e6f7a8b-x', null, 42]) assert.equal(L.parseAdRef(bad), null, String(bad))
})

test('which orders count, and per version', () => {
  const row = (ref, extra = {}) => ({ ref, status: 'paid', payment_status: 'paid', payment_method: 'stripe', total_cents: 49000, currency: 'czk', ...extra })
  const rows = [
    row('1a2b3c4d-5e6f7a8b'),
    row('1a2b3c4d-5e6f7a8b', { status: 'pending', payment_status: 'pending', payment_method: 'dobirka', total_cents: 52000 }),
    row('1a2b3c4d-5e6f7a8b', { status: 'pending', payment_status: 'pending', payment_method: 'stripe' }), // never paid
    row('1a2b3c4d-99990000', { status: 'cancelled' }),
    row('1a2b3c4d-99990000', { payment_status: 'test_paid' }),
    row('1a2b3c4d-99990000', { currency: 'eur', total_cents: 1999 }),
    row('ffffffff-5e6f7a8b'), // another ad
    row('1a2b3c4d'), // the whole ad, no version
  ]
  const s = L.adSalesOf(GEN, [ITEM, ITEM2], rows)
  assert.deepEqual(s.items[ITEM], { orders: 2, paid: 1, revenue: [{ currency: 'CZK', cents: 101000 }] })
  assert.deepEqual(s.items[ITEM2], { orders: 1, paid: 1, revenue: [{ currency: 'EUR', cents: 1999 }] })
  assert.equal(s.total.orders, 4)
  assert.deepEqual(s.total.revenue, [{ currency: 'CZK', cents: 150000 }, { currency: 'EUR', cents: 1999 }])
  const byItem = L.adSalesByItem([{ id: ITEM, generationId: GEN }], rows)
  assert.equal(byItem.get(ITEM).orders, 2)
  assert.equal(byItem.has(ITEM2), false)
})

test('the ad opens the product’s page when the store sells it', () => {
  const products = [{ name: 'Brána', slug: 'brana' }, { name: 'Branka bez cukru', slug: 'branka-bez-cukru' }]
  assert.equal(L.adDestinationPath('BRANKA BEZ CUKRU', products), '/products/branka-bez-cukru')
  assert.equal(L.adDestinationPath('Něco jiného', products), null)
  assert.equal(L.adDestinationPath('Zlá', [{ name: 'Zlá', slug: '../admin' }]), null)
})

test('the whole way: Qads link → store cookie → checkout → platform → this ad', () => {
  const link = L.buildAdLink({ destination: 'https://shop.cz/products/branka', network: 'tiktok', generationId: GEN, version, productName: 'Branka' })
  const click = S.attributionFromSearch(new URL(link).search, 1796640000)
  const header = `consent=1; ${S.attributionCookie(click, true).split(';')[0]}`
  const sent = S.attributionFromCookieHeader(header)
  const stored = M.cleanAttribution(JSON.parse(JSON.stringify(sent)))
  assert.deepEqual(L.parseAdRef(stored.utm_id), { gen: '1a2b3c4d', item: '5e6f7a8b' })
  const s = L.adSalesOf(GEN, [ITEM], [{ ref: stored.utm_id, status: 'paid', payment_status: 'paid', payment_method: 'stripe', total_cents: 39900, currency: 'czk' }])
  assert.equal(s.items[ITEM].orders, 1)
})

test('the Dashboard shows a version’s orders on its card', () => {
  const gens = [{ id: GEN, product_name: 'Branka', project_id: null, status: 'completed', created_at: '2026-12-01T00:00:00Z' }]
  const rows = [{ id: ITEM, generation_id: GEN, kind: 'video', format: '9:16', status: 'completed', created_at: '2026-12-01T00:00:00Z' }]
  const tally = { orders: 3, paid: 2, revenue: [{ currency: 'CZK', cents: 147000 }] }
  const [withSales] = G.qadsItems(gens, rows, new Map(), new Map([[ITEM, tally]]))
  assert.deepEqual(withSales.sales, tally)
  const [without] = G.qadsItems(gens, rows)
  assert.equal(without.sales, undefined)
})

test('the panel and its styles follow the Qads rules', () => {
  const ui = read('../app/qads/QadsAdLink.tsx')
  assert.doesNotMatch(ui, /higgsfield|elevenlabs/i)
  const css = read('../app/qads/qads-panels.css')
  const rules = css.slice(css.indexOf('ad link + the orders it brought'))
  for (const line of rules.split('\n').filter((l) => l.includes('{') && !l.trim().startsWith('@'))) {
    assert.match(line.trim(), /^\.qz /, line)
  }
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b/i, 'tokens only')
  // A long store address must never widen the mock ad: its grid track and the address line may
  // shrink (the picture was blown up past the sheet before), and on phones it is one compact row.
  assert.match(rules, /\.qz \.qa-mock \{[^}]*grid-template-columns: minmax\(0, 1fr\)/)
  assert.match(rules, /\.qz \.qa-mock-f \{ min-width: 0;/)
  assert.match(rules, /@media \(max-width: 860px\)[\s\S]*\.qz \.qa-mock \{[^}]*grid-template-areas/)
  assert.match(rules, /\.qz \.qa-row-t small \{(?![^}]*nowrap)[^}]*\}/, 'the row text wraps on narrow cards')
})
