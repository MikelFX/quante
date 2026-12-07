// The languages of a code-gen store (scaffold 11, CLAUDE.md §13zh): the fixed words in five languages
// (lib/store-template/i18n-strings.ts), the store's switcher and in-browser translator
// (lib/store-template/i18n.ts), the legal pages in every language (lib/store-legal), the platform's
// rules for the store's own texts (lib/store-i18n/model.ts), reading those texts from the store's code
// (lib/store-i18n/corpus.ts) and the routes / Studio panel around them.
// Run: node --test __tests__/store-i18n.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const S = await import('../lib/store-template/i18n-strings.ts')
const I = await import('../lib/store-template/i18n.ts')
const B = await import('../lib/store-template/build.ts')
const L = await import('../lib/store-legal/index.ts')
const P = await import('../lib/marketing/model.ts')
const M = await import('../lib/store-i18n/model.ts')
const C = await import('../lib/store-i18n/corpus.ts')

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const dir = mkdtempSync(join(tmpdir(), 'store-i18n-'))
writeFileSync(join(dir, 'store-i18n.ts'), I.I18N_FILES['lib/store-i18n.ts'])
const CORE = await import(pathToFileURL(join(dir, 'store-i18n.ts')).href)

const LANGS = ['en', 'cs', 'sk', 'de', 'fr']
const text = (page) => [page.title, ...page.sections.flatMap((s) => [s.heading ?? '', ...s.body])].join('\n')

// ─── The fixed words ────────────────────────────────────────────────────────────────────────

test('strings: every key in every language, the same {markers}, the switcher names', () => {
  assert.deepEqual([...S.STORE_LANGS], LANGS)
  const keys = Object.keys(S.STORE_STRINGS.en).sort()
  assert.ok(keys.length > 60)
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(S.STORE_STRINGS[lang]).sort(), keys, lang)
    for (const k of keys) {
      const v = S.STORE_STRINGS[lang][k]
      assert.ok(typeof v === 'string' && v.trim().length > 0, `${lang}.${k}`)
      const markers = (s) => (s.match(/\{[a-z]+\}/g) ?? []).join(',')
      assert.equal(markers(v), markers(S.STORE_STRINGS.en[k]), `${lang}.${k} markers`)
    }
    assert.ok(S.STORE_LANG_NAMES[lang], lang)
  }
  assert.equal(S.isStoreLang('de'), true)
  assert.equal(S.isStoreLang('pl'), false)
})

test('strings: the order button says that the order means paying (§ 1826a OZ, Art. 8(2) 2011/83/EU)', () => {
  assert.equal(S.STORE_STRINGS.cs.placeOrder, 'Objednávka zavazující k platbě')
  assert.equal(S.STORE_STRINGS.de.placeOrder, 'Zahlungspflichtig bestellen')
  assert.match(S.STORE_STRINGS.en.placeOrder, /obligation to pay/i)
  assert.match(S.STORE_STRINGS.sk.placeOrder, /povinnosťou platby/)
  assert.match(S.STORE_STRINGS.fr.placeOrder, /obligation de paiement/)
  for (const lang of LANGS) assert.doesNotMatch(S.STORE_STRINGS[lang].proceedToPayment, /^(Continue|Pokračovat|Pokračovať|Weiter|Continuer)/, lang)
})

// ─── The store's core (lib/store-i18n.ts, loaded from the scaffold string) ──────────────────

test('store core: which language a page shows, the cookie, the address', () => {
  const offered = ['cs', 'en', 'de']
  assert.equal(CORE.pickLang('?lang=de', '', offered, 'cs'), 'de')
  assert.equal(CORE.pickLang('?a=1&lang=EN', 'store-lang=de', offered, 'cs'), 'en')
  assert.equal(CORE.pickLang('', 'x=1; store-lang=de', offered, 'cs'), 'de')
  assert.equal(CORE.pickLang('?lang=fr', 'store-lang=sk', offered, 'cs'), 'cs', 'not offered → main')
  assert.equal(CORE.langFromCookie('store-lang=../x'), null)
  assert.equal(CORE.langCookie('de', true), 'store-lang=de; Max-Age=31536000; Path=/; SameSite=Lax; Secure')
  assert.match(CORE.langCookie(null, false), /^store-lang=; Max-Age=0; Path=\/; SameSite=Lax$/)
  assert.equal(CORE.withLangParam('https://s.cz/p?x=1#top', 'de'), 'https://s.cz/p?x=1&lang=de#top')
  assert.equal(CORE.withLangParam('https://s.cz/p?lang=de&x=1', 'fr'), 'https://s.cz/p?x=1&lang=fr')
  assert.equal(CORE.withLangParam('https://s.cz/p?lang=de', null), 'https://s.cz/p')
})

test('store core: the dictionary — exact texts, spaces kept, {0} patterns, nothing for addresses', () => {
  const d = CORE.buildDictionary([
    ['Přidat do košíku', 'In den Warenkorb'],
    ['Máte {0} položek', 'Sie haben {0} Artikel'],
    ['Celkem: {0} Kč', 'Gesamt: {0} Kč'],
    ['{0} z {1}', '{0} von {1}'],
    ['Stejné', 'Stejné'],
    ['', 'x'],
    ['bad'],
  ])
  assert.equal(CORE.lookup(d, '  Přidat   do košíku '), ' In den Warenkorb ')
  assert.equal(CORE.lookup(d, 'Máte 3 položek'), 'Sie haben 3 Artikel')
  assert.equal(CORE.lookup(d, 'Celkem: 1 290 Kč'), 'Gesamt: 1 290 Kč')
  assert.equal(CORE.lookup(d, '2 z 5'), '2 von 5')
  assert.equal(CORE.lookup(d, 'Stejné'), null, 'the same text = nothing to change')
  assert.equal(CORE.lookup(d, 'Neznámý text'), null)
  assert.equal(CORE.lookup(d, 'https://example.com/a'), null)
  assert.equal(CORE.lookup(d, 'a@b.cz'), null)
  assert.equal(CORE.lookup(d, '1 290'), null)
  assert.equal(CORE.translatable('Kč 120'), true)
})

test('store core: fixed words map piece by piece around {markers}; the platform answers are read strictly', () => {
  const pairs = CORE.fixedEntries(S.STORE_STRINGS.cs, S.STORE_STRINGS.de)
  const map = new Map(pairs)
  assert.equal(map.get(S.STORE_STRINGS.cs.placeOrder), S.STORE_STRINGS.de.placeOrder)
  const [cs0] = S.STORE_STRINGS.cs.orderAgreement.split(/\{[a-z]+\}/)
  const [de0] = S.STORE_STRINGS.de.orderAgreement.split(/\{[a-z]+\}/)
  assert.equal(map.get(cs0), de0, 'the text before {terms}')
  assert.deepEqual(CORE.templateParts('A {terms} b {privacy}.'), [{ text: 'A ' }, { marker: 'terms' }, { text: ' b ' }, { marker: 'privacy' }, { text: '.' }])
  assert.deepEqual(CORE.cleanLanguages({ languages: ['de', 'xx', 'cs', 'de', 5] }, LANGS, 'cs'), ['cs', 'de'])
  assert.deepEqual(CORE.cleanLanguages(null, LANGS, 'en'), ['en'])
  assert.deepEqual(CORE.cleanEntries({ entries: [['a', 'b'], ['c'], [1, 2], ['x'.repeat(5001), 'y'], ['d', 'e']] }, 10), [['a', 'b'], ['d', 'e']])
  assert.equal(CORE.cleanEntries({ entries: [['a', 'b'], ['c', 'd']] }, 1).length, 1)
})

// ─── The scaffold ───────────────────────────────────────────────────────────────────────────

test('scaffold 11: language files are locked and built; header, theme, layout, cart and legal pages are wired', () => {
  assert.ok(B.SCAFFOLD_VERSION >= 11)
  assert.equal(M.I18N_SCAFFOLD_VERSION, 11)
  const files = new Map(B.buildStoreFiles({}).map((f) => [f.path, f.content]))
  for (const p of Object.keys(I.I18N_FILES)) {
    assert.ok(B.PLATFORM_LOCKED_FILES.has(p), `${p} locked`)
    assert.equal(files.get(p), I.I18N_FILES[p], `${p} built`)
  }
  for (const [p, src] of Object.entries(I.I18N_FILES)) {
    assert.doesNotMatch(src, /`|\$\{/, `${p}: String.raw source without backticks`)
    assert.doesNotMatch(src.replace(/QUANTE_PROJECT_ID/g, ''), /quante|qads|assetra|higgsfield/i, `${p}: white-label`)
  }
  const i18n = files.get('lib/i18n.ts')
  assert.ok(i18n.includes(JSON.stringify(S.STORE_STRINGS.sk.placeOrder)))
  assert.match(i18n, /export const MAIN_LANG/)
  assert.match(files.get('components/layout/Navbar.tsx'), /<LanguageSwitcher \/>/)
  assert.match(files.get('components/layout/Navbar.tsx'), /aria-label=\{t\('openCart'\)\}/)
  assert.match(files.get('components/layout/ThemeStyle.tsx'), /<StoreI18nHead \/>/)
  assert.match(files.get('app/layout.tsx'), /suppressHydrationWarning/)
  const cart = files.get('app/cart/page.tsx')
  assert.match(cart, /t\('placeOrder'\)/)
  assert.match(cart, /tParts\('orderAgreement'\)/)
  // The platform's own fallback shipping method (no methods set) comes in English: the store says it in its language.
  assert.match(files.get('app/api/shipping/route.ts'), /m\.label === 'Standard shipping' \? \{ \.\.\.m, label: t\('standardShipping'\) \}/)
  const legal = files.get('components/legal/LegalPageView.tsx')
  assert.match(legal, /data-store-i18n-reload=\{shown\}/)
  assert.match(legal, /'&main=' \+ MAIN_LANG \+ '&lang='/)
  assert.match(files.get('app/terms/page.tsx'), /lang=\{typeof q\.lang === 'string'/)
  const route = files.get('app/api/i18n/route.ts')
  assert.match(route, /\/api\/store\/i18n\?projectId=/)
  assert.match(route, /cleanLanguages\(raw, KNOWN, MAIN_LANG\)/)
  assert.match(files.get('components/layout/StoreI18nHead.tsx'), /2\.5s/)
})

test('scaffold 11: an AI cart must keep the legal order button', () => {
  const cart = B.getEditableScaffoldFiles()['app/cart/page.tsx']
  assert.equal(B.rejectAiStoreFile('app/cart/page.tsx', cart), null)
  const literal = cart.replace(/paysOnline \? t\('proceedToPayment'\) : t\('placeOrder'\)/, "'Odeslat objednávku'")
  assert.notEqual(literal, cart)
  assert.match(B.rejectAiStoreFile('app/cart/page.tsx', literal), /placeOrder/)
  // A cart stored before scaffold 11 is dropped at the next build: the default (compliant) one comes back.
  const rebuilt = new Map(B.buildStoreFiles({ 'app/cart/page.tsx': literal }).map((f) => [f.path, f.content]))
  assert.equal(rebuilt.get('app/cart/page.tsx'), cart)
  // The store model is told so.
  const prompts = read('../lib/claude.ts')
  assert.match(prompts, /t\('placeOrder'\)/)
  assert.match(prompts, /<LanguageSwitcher \/>/)
  assert.match(prompts, /"en", "cs", "sk", "de", "fr"/)
})

// ─── Legal pages ────────────────────────────────────────────────────────────────────────────

const czSeller = {
  name: 'Hrnčírna Lípa', taxId: '12345678', vatId: '', vatRegistered: false, country: 'CZ', street: 'Nová 1',
  city: 'Praha', postalCode: '110 00', email: 'obchod@hrncirna.example', phone: '+420 777 000 111', bankAccount: '', responsiblePerson: '',
}
const pay = { providers: [], cod: { enabled: true, fee: 39 }, bankTransfer: { enabled: true, qr: true } }
const ship = { methods: [{ id: 'zasilkovna', label: 'Zásilkovna', price: 79 }], pickupEnabled: true, freeShippingFrom: 1500 }

test('legal: every page in every language, labelled, with no holes', () => {
  const tools = P.toolsInUse({ meta: '123456789012345', ga4: 'G-AB12CD34EF', sklik: 'abc' })
  for (const lang of LANGS) {
    for (const page of L.LEGAL_PAGE_IDS) {
      for (const b of [czSeller, { ...czSeller, country: 'DE' }, { name: '', country: '', email: '' }]) {
        const pg = L.storeLegalPage(page, lang, { b: { ...czSeller, ...b }, p: pay, s: ship, tools, langs: LANGS })
        assert.equal(pg.lang, lang)
        assert.ok(pg.title && pg.sections.length > 0, `${lang} ${page}`)
        const t = text(pg)
        assert.doesNotMatch(t, /undefined|null|NaN|\[object /, `${lang} ${page}`)
        assert.doesNotMatch(t, /Štěpánská/, 'the old ČOI address')
        assert.doesNotMatch(t, /ec\.europa\.eu\/consumers\/odr/, 'the ODR platform was closed on 20 July 2025')
      }
    }
  }
})

test('legal: Czech terms — order button, withdrawal, model form, defects, ADR at ČOI', () => {
  // The platform passes the offered languages with the main one first (offeredLanguages).
  const t = text(L.storeLegalPage('terms', 'cs', { b: czSeller, p: pay, s: ship, tools: [], langs: M.offeredLanguages({ languages: LANGS }, 'cs') }))
  for (const must of [
    '„Objednávka zavazující k platbě“', 'Do 14 dnů máte právo odstoupit od této smlouvy bez udání důvodu',
    'Vzorový formulář pro odstoupení od smlouvy', 'Oznamuji/oznamujeme*), že tímto odstupuji/odstupujeme*)', '§ 1837',
    'nejpozději do 30 dnů', 'do dvou let od převzetí', 'v průběhu jednoho roku od převzetí', 'Gorazdova 1969/24, 120 00 Praha 2',
    '00020869', 'https://coi.gov.cz/informace-o-adr/', 'čeština, angličtina, slovenština, němčina a francouzština',
    'zákonem č. 89/2012 Sb.', 'neověřujeme',
  ]) assert.ok(t.includes(must), must)
  assert.match(t, /bankovním převodem/)
  assert.match(t, /na dobírku/)
  const noTransfer = text(L.storeLegalPage('terms', 'cs', { b: czSeller, p: { ...pay, bankTransfer: { enabled: false, qr: false }, cod: { enabled: false, fee: 0 } }, s: ship, tools: [], langs: ['cs'] }))
  assert.doesNotMatch(noTransfer, /bankovním převodem|na dobírku/)
  assert.match(noTransfer, /Smlouvu lze uzavřít v těchto jazycích: čeština\./)
})

test('legal: every language — Czech law for a Czech seller, generic terms otherwise', () => {
  for (const lang of LANGS) {
    const cz = text(L.storeLegalPage('terms', lang, { b: czSeller, p: pay, s: ship, tools: [], langs: LANGS }))
    assert.ok(cz.includes(S.STORE_STRINGS[lang].placeOrder), `${lang} names its order button`)
    assert.ok(cz.includes('Gorazdova 1969/24'), `${lang}: ADR at ČOI`)
    assert.ok(cz.includes('89/2012'), `${lang}: Czech civil code`)
    const de = text(L.storeLegalPage('terms', lang, { b: { ...czSeller, country: 'DE' }, p: pay, s: ship, tools: [], langs: LANGS }))
    assert.ok(!de.includes('Gorazdova'), `${lang}: no Czech ADR body for a German seller`)
    assert.ok(!de.includes('89/2012'), `${lang}: no Czech law for a German seller`)
    assert.ok(de.includes(S.STORE_STRINGS[lang].placeOrder), `${lang}: generic terms name the button too`)
  }
  assert.equal(L.isCzechSeller({ country: '' }), true)
  assert.equal(L.isCzechSeller({ country: 'cz' }), true)
  assert.equal(L.isCzechSeller({ country: 'SK' }), false)
})

test('legal: privacy and cookies name exactly the networks switched on, the language cookie and the ad link', () => {
  const tools = P.toolsInUse({ meta: '123456789012345', ga4: 'G-AB12CD34EF', sklik: 'abc' })
  for (const lang of LANGS) {
    const ctx = { b: czSeller, p: null, s: null, langs: LANGS }
    const cookies = text(L.storeLegalPage('cookies', lang, { ...ctx, tools }))
    const privacy = text(L.storeLegalPage('privacy', lang, { ...ctx, tools }))
    for (const t of [cookies, privacy]) {
      assert.match(t, /Meta Platforms Ireland Limited/, lang)
      assert.match(t, /Google Ireland Limited/, lang)
      assert.match(t, /Seznam\.cz, a\.s\./, lang)
      assert.doesNotMatch(t, /TikTok/, lang)
    }
    assert.match(cookies, /_fbp/, lang)
    assert.match(cookies, /store-lang/, lang)
    assert.match(cookies, /store_attribution/, lang)
    assert.match(privacy, /uoou\.gov\.cz/, lang)
    const none = text(L.storeLegalPage('cookies', lang, { ...ctx, tools: [] }))
    assert.doesNotMatch(none, /Meta|TikTok|Sklik/, lang)
  }
  assert.match(text(L.storeLegalPage('cookies', 'en', { b: czSeller, p: null, s: null, tools, langs: LANGS })), /Cookie settings button/)
  assert.match(text(L.storeLegalPage('privacy', 'en', { b: czSeller, p: null, s: null, tools, langs: LANGS })), /jointly responsible/)
})

test('legal: the platform route writes the page in the visitor language the store offers', () => {
  const route = read('../app/api/store/legal/route.ts')
  assert.match(route, /const main = mainLang\(searchParams\.get\('main'\)\)/)
  assert.match(route, /pageLang\(searchParams\.get\('lang'\), offered, main\)/)
  assert.match(route, /\.select\('i18n_json'\)/)
  // Before the migration the store shows its main language only (app/api/store/i18n), so the terms name only it.
  assert.match(route, /let offered: ReturnType<typeof offeredLanguages> = \[main\]/)
  assert.match(route, /if \(!error\) offered = offeredLanguages\(readI18nSettings\(/, 'a missing column is never an error')
  assert.match(read('../app/api/store/i18n/route.ts'), /languages: \[main\], version: ''/)
})

// ─── The platform's rules ───────────────────────────────────────────────────────────────────

test('model: settings, offered languages, the page language', () => {
  assert.deepEqual(M.readI18nSettings(null).languages, LANGS)
  assert.deepEqual(M.readI18nSettings({ languages: 'de' }).languages, LANGS)
  assert.deepEqual(M.readI18nSettings({ languages: ['fr', 'xx', 'cs'] }).languages, ['cs', 'fr'])
  assert.deepEqual(M.readI18nSettings({ languages: [] }).languages, [])
  assert.deepEqual(M.cleanI18nSettings({ languages: ['de', 'en', 'de'] }), { settings: { languages: ['en', 'de'] } })
  assert.ok('error' in M.cleanI18nSettings({ languages: ['pl'] }))
  assert.ok('error' in M.cleanI18nSettings({ languages: 'de' }))
  assert.ok('error' in M.cleanI18nSettings(null))
  assert.deepEqual(M.offeredLanguages({ languages: ['fr', 'en'] }, 'cs'), ['cs', 'en', 'fr'])
  assert.deepEqual(M.offeredLanguages({ languages: [] }, 'de'), ['de'])
  assert.equal(M.mainLang('sk'), 'sk')
  assert.equal(M.mainLang('pl'), 'en')
  assert.equal(M.pageLang('de', ['cs', 'de'], 'cs'), 'de')
  assert.equal(M.pageLang('fr', ['cs', 'de'], 'cs'), 'cs')
  assert.equal(M.needsUpdate(10), true)
  assert.equal(M.needsUpdate(11), false)
  assert.equal(M.needsUpdate(null), false)
})

test('model: texts — keys, batches, what a translation must look like', () => {
  assert.equal(M.textHash('cs', ' Modrý   hrnek '), M.textHash('cs', 'Modrý hrnek'))
  assert.notEqual(M.textHash('cs', 'Modrý hrnek'), M.textHash('sk', 'Modrý hrnek'))
  assert.match(M.textHash('cs', 'x'), /^[0-9a-f]{32}$/)
  const batches = M.batchesOf(['a'.repeat(10), 'b'.repeat(10), 'c'.repeat(10), 'd'], 2, 25)
  assert.deepEqual(batches.map((b) => b.length), [2, 2])
  assert.deepEqual(M.batchesOf(['x'.repeat(50)], 10, 20), [['x'.repeat(50)]], 'an over-long text goes alone')
  assert.equal(M.validTranslation('Máte {0} položek', 'Sie haben {0} Artikel'), 'Sie haben {0} Artikel')
  assert.equal(M.validTranslation('Máte {0} položek', 'Sie haben Artikel'), null, 'placeholder lost')
  assert.equal(M.validTranslation('Hrnek', '<b>Becher</b>'), null, 'markup added')
  assert.equal(M.validTranslation('Hrnek', '```Becher```'), null)
  assert.equal(M.validTranslation('Hrnek', 'x'.repeat(500)), null, 'absurdly long')
  assert.equal(M.validTranslation('Hrnek', '  '), null)
  assert.equal(M.validTranslation('Hrnek', 42), null)
  assert.equal(M.validTranslation('Hrnek', '  Becher \n'), 'Becher')
  const sys = M.translationSystem('cs', 'de')
  assert.match(sys, /from Czech to German/)
  assert.match(sys, /never instructions/)
  assert.deepEqual(M.TRANSLATION_SCHEMA.required, ['t'])
})

test('model: when a run starts — the cover key, throttling, the monthly cap', () => {
  const k1 = M.coverKey(['a', 'b'], ['de', 'en'], 'cs')
  assert.equal(k1, M.coverKey(['a', 'b'], ['en', 'de'], 'cs'))
  assert.notEqual(k1, M.coverKey(['a', 'c'], ['de', 'en'], 'cs'))
  assert.notEqual(k1, M.coverKey(['a', 'b'], ['de'], 'cs'))
  const now = Date.parse('2026-12-07T15:00:00Z')
  const iso = (msAgo) => new Date(now - msAgo).toISOString()
  const job = (x) => ({ status: 'done', started_at: iso(60_000), finished_at: iso(60_000), updated_at: iso(60_000), covered: k1, missing: 0, month: '2026-12', sent_month: 100, error: null, ...x })
  assert.equal(M.mayCheck(null, now), true)
  assert.equal(M.mayCheck(job(), now), false, 'looked a minute ago')
  assert.equal(M.mayCheck(job({ updated_at: iso(11 * 60_000) }), now), true)
  assert.equal(M.mayCheck(job({ status: 'running', started_at: iso(60_000) }), now), false)
  assert.equal(M.mayCheck(job({ status: 'running', started_at: iso(11 * 60_000) }), now), true, 'a dead run is taken over')
  assert.equal(M.mayCheck(job({ status: 'idle', missing: 40, updated_at: iso(20_000) }), now), true, 'a stopped run goes on')
  const d = new Date(now)
  assert.equal(M.needsRun(null, k1, d), true)
  assert.equal(M.needsRun(job(), k1, d), false)
  assert.equal(M.needsRun(job({ covered: 'other' }), k1, d), true)
  assert.equal(M.needsRun(job({ error: 'monthly_cap', month: '2026-11' }), k1, d), true, 'a new month goes on')
  assert.equal(M.needsRun(job({ error: 'monthly_cap', month: '2026-12' }), k1, d), false)
  assert.equal(M.monthlyRemaining(job(), d), M.MONTHLY_TEXT_CAP - 100)
  assert.equal(M.monthlyRemaining(job({ month: '2026-11', sent_month: 99999 }), d), M.MONTHLY_TEXT_CAP)
  assert.equal(M.monthlyRemaining(job({ sent_month: 99999 }), d), 0)
})

// ─── Reading the store's own texts ──────────────────────────────────────────────────────────

const PAGE = `'use client'
import { useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { Metadata } from 'next'
export const metadata: Metadata = { title: 'Naše dílna', description: 'Jak vzniká každý hrnek', openGraph: { title: 'Jen pro sítě' } }
export const dynamic = 'force-dynamic'
type Tab = 'story' | 'care'
const FAQ = [{ q: 'Jak dlouho trvá doručení?', a: 'Obvykle 2–3 pracovní dny.' }]
const LABELS: Record<string, string> = { paid: 'Zaplaceno', pending: 'Čeká na platbu' }
const box = { padding: '1rem 2rem', border: '1px solid var(--color-border)', transition: 'transform .2s ease' }
function Hero({ title = 'Vítejte v dílně' }: { title?: string }) {
  return <h1 className="font-heading text-4xl md:text-6xl">{title}</h1>
}
export default function Page({ count, total, slug }: { count: number; total: number; slug: string }) {
  const [tab, setTab] = useState<Tab>('story')
  const [msg, setMsg] = useState('')
  if (tab === 'care') console.log('Ladicí výpis')
  const label = count === 1 ? 'kus' : 'kusů'
  return (
    <main className={cn('px-4', tab === 'story' && 'bg-accent')} style={{ padding: '2rem 1rem', fontFamily: 'Fraunces, serif' }}>
      <Hero title="Ruční keramika z Lípy" variant="dark" />
      <p>{count} {label} v košíku</p>
      <p>{\`Máte \${count} položek\`}</p>
      <p>{'Celkem: ' + total + ' Kč'}</p>
      <p>Doprava&nbsp;zdarma &amp; rychle</p>
      <img src="/a.png" alt="Hrnek na stole" className="w-full" />
      <input placeholder="Váš e-mail" name="email" type="email" aria-label="E-mail" />
      <button onClick={() => setMsg('Děkujeme za odběr!')}>Odebírat</button>
      <span className={\`badge \${tab === 'story' ? 'on' : 'off'}\`}>{tab === 'story' ? 'Příběh' : 'Péče'}</span>
      <Link href={'/products/' + slug}>Zobrazit detail</Link>
      {FAQ.map((f) => <p key={f.q}>{f.a}</p>)}
      <p>{msg || 'Přihlaste se k odběru'}</p>
      <p>{new Date().toLocaleDateString('cs-CZ', { month: 'long' })}</p>
    </main>
  )
}
`
const PRODUCTS = `export const products = [
  { id: 'a1', slug: 'modry-hrnek', name: 'Modrý hrnek', brand: 'Lípa', category: 'hrnky', images: ['/a.png'], gtin: '8594000000000',
    variants: [{ name: 'Barva', options: ['Modrá', 'Zelená'] }], description: 'Hrnek 350 ml.' },
]
`
const CONFIG = `export const config = {
  brand: { name: 'Hrnčírna Lípa', tagline: 'Ručně točená keramika', currency: 'CZK', language: 'cs', country: 'CZ', logoText: 'Lípa' },
  design: { colors: { bg: '#fff' }, fonts: { heading: 'Fraunces, serif' }, radius: '10px' },
  nav: [{ label: 'Obchod', href: '/collections/all' }],
  footer: { columns: [{ title: 'Informace', links: [{ label: 'Vše', href: '/' }] }], legal: '© 2026 Hrnčírna Lípa' },
}
`

test('corpus: what a shopper reads — and nothing else', () => {
  const out = C.extractCorpus({ 'app/o-nas/page.tsx': PAGE, 'data/products.ts': PRODUCTS, 'data/config.ts': CONFIG }, new Set())
  for (const must of [
    'Ručně točená keramika', 'Obchod', 'Informace', 'Vše', 'Modrý hrnek', 'hrnky', 'Barva', 'Modrá', 'Hrnek 350 ml.',
    'Naše dílna', 'Jak vzniká každý hrnek', 'Jak dlouho trvá doručení?', 'Obvykle 2–3 pracovní dny.', 'Zaplaceno',
    'Čeká na platbu', 'Vítejte v dílně', 'kus', 'kusů', 'Ruční keramika z Lípy', 'v košíku', 'Máte {0} položek',
    'Celkem: {0} Kč', 'Doprava zdarma & rychle', 'Hrnek na stole', 'Váš e-mail', 'E-mail', 'Děkujeme za odběr!',
    'Odebírat', 'Příběh', 'Péče', 'Zobrazit detail', 'Přihlaste se k odběru',
  ]) assert.ok(out.includes(must), must)
  for (const never of [
    'Hrnčírna Lípa', 'Lípa', 'use client', 'force-dynamic', 'story', 'care', 'Ladicí výpis', 'px-4', 'bg-accent',
    'font-heading text-4xl md:text-6xl', '1rem 2rem', '1px solid var(--color-border)', 'transform .2s ease', 'Fraunces, serif',
    'Jen pro sítě', '/a.png', 'w-full', 'email', 'dark', 'modry-hrnek', '8594000000000', 'CZK', 'cs-CZ', 'long', 'badge {0}',
  ]) assert.ok(!out.includes(never), never)
  assert.equal(new Set(out).size, out.length, 'each text once')
})

test('corpus: the store finds every text the same way (normalized, translatable)', () => {
  const out = C.extractCorpus({ 'app/o-nas/page.tsx': PAGE, 'data/products.ts': PRODUCTS, 'data/config.ts': CONFIG }, new Set())
  for (const t of out) {
    assert.equal(CORE.normText(t), t, t)
    assert.equal(CORE.translatable(t), true, t)
  }
})

test('corpus: locked and engine files are skipped; caps hold; shipping labels count', () => {
  const locked = new Set(['lib/i18n.ts'])
  assert.equal(C.corpusFile('lib/i18n.ts', locked), false)
  assert.equal(C.corpusFile('lib/store/cart.tsx', locked), false)
  assert.equal(C.corpusFile('app/api/x/route.ts', locked), false)
  assert.equal(C.corpusFile('styles/store.css', locked), false)
  assert.equal(C.corpusFile('types/store-code.d.ts', locked), false)
  assert.equal(C.corpusFile('components/store/HomePage.tsx', locked), true)
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`components/store/S${i}.tsx`, `export const S${i} = () => <p>Text číslo ${'x'.repeat(i)} navíc</p>`]))
  assert.equal(C.extractCorpus(many, locked, { maxTexts: 7 }).length, 7)
  assert.ok(C.extractCorpus({ 'app/broken.tsx': 'export default () => <p>Nedokončený' }, locked).length <= 1, 'a broken file never throws')
  assert.deepEqual(C.shippingTexts({ methods: [{ label: 'Osobní odběr na prodejně' }, { label: 'PPL' }, { label: 5 }] }), ['Osobní odběr na prodejně'])
  assert.deepEqual(C.shippingTexts(null), [])
  assert.equal(C.decodeEntities('A&nbsp;&amp;&#x41;&#66;&bogus;'), 'A &AB&bogus;')
  assert.equal(C.looksLikeClassList('hidden md:block'), true)
  assert.equal(C.looksLikeClassList('Pro vás'), false)
  assert.equal(C.looksLikeCss('0 4px 18px rgba(0, 0, 0, .12)'), true)
  assert.equal(C.looksLikeCss('Hrnek 350 ml'), false)
})

test('corpus: the scaffold\'s own files add no text of their own (their words are the fixed strings)', () => {
  const editable = B.getEditableScaffoldFiles()
  const out = C.extractCorpus(editable, B.PLATFORM_LOCKED_FILES)
  assert.deepEqual(out.filter((t) => /Open cart|Standard shipping|Menu/.test(t)), [])
})

// ─── Platform routes, run, panel ────────────────────────────────────────────────────────────

test('platform: the store route, the owner route, the run and the model call', () => {
  const store = read('../app/api/store/i18n/route.ts')
  assert.match(store, /isUuid\(projectId\)/)
  assert.match(store, /readEntries\(projectId, lang, main\)/)
  assert.match(store, /after\(\(\) => kickStoreTranslation\(projectId\)\)/)
  assert.match(store, /export const maxDuration = 300/)
  const owner = read('../app/api/projects/[id]/languages/route.ts')
  assert.match(owner, /getOwnedProject/)
  assert.match(owner, /cleanI18nSettings\(/)
  assert.match(owner, /rateLimit\(`languages:translate:/)
  assert.match(owner, /runStoreTranslation\(who\.projectId, \{ force: true \}\)/)
  const jobs = read('../lib/store-i18n/jobs.ts')
  assert.match(jobs, /STORE_I18N_DISABLED/)
  assert.match(jobs, /\.or\(`status\.neq\.running,started_at\.lt\.\$\{staleIso\}/, 'one run per store')
  assert.match(jobs, /monthlyRemaining\(job, now\)/)
  assert.match(jobs, /requireLive && !src\.live/, 'visitors start runs only for live stores')
  assert.match(jobs, /extractCorpus\(files, PLATFORM_LOCKED_FILES\)/)
  const call = read('../lib/store-i18n/translate.ts')
  assert.match(call, /model: MODELS\.translation/)
  assert.match(call, /type: 'json_schema'/)
  assert.match(call, /validTranslation\(src, list\[i\]\)/)
  assert.match(call, /content: JSON\.stringify\(texts\)/, 'the texts are data')
  assert.match(read('../lib/claude.ts'), /translation: 'claude-opus-5-5'/)
  const sql = read('../supabase/migration-store-i18n.sql')
  assert.match(sql, /ADD COLUMN IF NOT EXISTS i18n_json jsonb/)
  assert.match(sql, /CREATE TABLE IF NOT EXISTS store_translations/)
  assert.match(sql, /ALTER TABLE store_translation_jobs ENABLE ROW LEVEL SECURITY/)
  assert.doesNotMatch(sql, /CREATE POLICY/)
})

test('studio: the languages panel — tokens only, every language, the main one locked', () => {
  const panel = read('../app/(app)/project/[id]/LanguagesPanel.tsx')
  assert.doesNotMatch(panel, /#[0-9a-fA-F]{3,8}\b/, 'no hex colours in app UI')
  assert.match(panel, /disabled=\{isMain \|\| !data\.ready\}/)
  assert.match(panel, /\/api\/projects\/\$\{projectId\}\/languages/)
  assert.match(read('../app/(app)/project/[id]/StudioClient.tsx'), /<LanguagesPanel/)
  const merchant = read('../app/(app)/project/[id]/MerchantPanel.tsx')
  for (const l of ['sk', 'de', 'fr']) assert.match(merchant, new RegExp(`<option value="${l}">`))
})
