// Four languages, picked by hand (owner 2026-12-16: „klasický výběr ruční jazyků… angličtiny, češtiny,
// němčiny a ruštiny“): one address for every language, the visitor's choice in `?lang=` / the q_lang
// cookie, Czech by default, never by country. Prices come from the same code in every language,
// <html lang> and Content-Language follow the choice, retired addresses redirect for good.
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

const L = await import('../lib/site-lang.ts')
const I = await import('../content/assetra/tool-pricing-intl.ts')
const P = await import('../content/assetra/tool-pricing.ts')
const D = await import('../lib/domains.ts')
const { LANG_SCRIPT } = await import('../lib/lang-script.ts')
const { CREDIT_COSTS } = await import('../lib/config.ts')
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

test('prices in every language come from the same code', () => {
  const gen = P.toolPriceTable('en').find((g) => g.slug === 'studio').rows.find((r) => r.label === 'Generating a store')
  assert.equal(gen.value, P.creditsEn(CREDIT_COSTS.generate))
  assert.equal(P.toolPricingEn.packs.length, P.toolPricing.packs.length)
  P.toolPricingEn.packs.forEach((p, i) => assert.equal(p.price, P.toolPricing.packs[i].price.replace(',', '.')))
  for (const lang of ['en', 'de', 'ru']) {
    assert.equal(I.costRowsIntl(lang).length, P.toolPricing.costs.length, lang)
    for (const slug of ['studio', 'import', 'edit', 'audit', 'ads']) {
      const rows = I.moduleCostsIntl(slug, lang)
      const cs = P.moduleCosts(slug)
      assert.ok(cs.length > 0, slug)
      assert.equal(rows.length, cs.length, `${lang} ${slug}`)
      // the same numbers as the Czech rows
      rows.forEach((r, i) => assert.deepEqual(r.value.match(/\d+/g), cs[i].value.match(/\d+/g), `${lang} ${slug} ${r.label}`))
    }
    const table = P.toolPriceTable(lang)
    assert.deepEqual(table.map((g) => g.rows.length), P.toolPriceTable('cs').map((g) => g.rows.length), lang)
  }
  assert.equal(L.ruCredits(1), '1 кредит')
  assert.equal(L.ruCredits(3), '3 кредита')
  assert.equal(L.ruCredits(12), '12 кредитов')
  assert.equal(L.ruCredits(21), '21 кредит')
})

test('one address per page: ?lang= for every language but Czech, hreflang for all four', () => {
  assert.deepEqual([...L.SITE_LANGS], ['cs', 'en', 'de', 'ru'])
  assert.equal(L.DEFAULT_LANG, 'cs')
  assert.equal(L.langUrl('/', 'cs'), '/')
  assert.equal(L.langUrl('/', 'de'), '/?lang=de')
  assert.equal(L.langUrl('/web-eshop', 'ru'), '/web-eshop?lang=ru')
  assert.equal(L.langUrl('/custom#ceny', 'en'), '/custom?lang=en#ceny')
  assert.deepEqual(L.langAlternates('/web-eshop'), {
    cs: '/web-eshop', en: '/web-eshop?lang=en', de: '/web-eshop?lang=de', ru: '/web-eshop?lang=ru', 'x-default': '/web-eshop',
  })
  // the choice: ?lang= first, then the cookie, else Czech — never the country or the browser
  assert.equal(L.chooseLang('de', 'ru'), 'de')
  assert.equal(L.chooseLang('DE', null), 'de')
  assert.equal(L.chooseLang('pl', 'ru'), 'ru')
  assert.equal(L.chooseLang(null, 'xx'), 'cs')
  assert.equal(L.chooseLang(undefined, undefined), 'cs')
  // pre-rendered variants
  assert.equal(L.variantPath('/custom', 'de'), '/l/de/custom')
  assert.deepEqual(L.fromVariantPath('/l/ru/produkty/branka'), { lang: 'ru', path: '/produkty/branka' })
  assert.equal(L.fromVariantPath('/l/pl/custom'), null)
  const seo = read('app/(site)/_components/seo.ts')
  assert.match(seo, /langAlternates\(path\)/)
  assert.match(seo, /const url = langUrl\(path, lang\)[\s\S]*canonical: url, languages: langAlternates\(path\)/)
})

test('the proxy renders the chosen language under the same address and remembers an explicit choice', () => {
  const proxy = read('proxy.ts')
  assert.match(proxy, /const lang = chooseLang\(asked, remembered\)/)
  assert.match(proxy, /url\.pathname = variantPath\(path, lang\)/)
  assert.match(proxy, /NextResponse\.rewrite\(url\)/)
  assert.match(proxy, /Content-Language', lang/)
  assert.match(proxy, /res\.cookies\.set\(LANG_COOKIE, asked/)
  // the internal variants are never a public address
  assert.match(proxy, /NextResponse\.redirect\(new URL\(v && lang \? langUrl\(v\.path, lang\) : '\/', url\), 308\)/)
  // nothing guesses the language from the country or IP
  assert.doesNotMatch(proxy + read('lib/site-lang.ts'), /x-vercel-ip-country|geo\.country|cf-ipcountry/i)
  // the website follows the choice on its own host, except its English pages
  for (const p of ['/custom', '/web-eshop', '/kapsa', '/agents', '/produkty']) assert.equal(D.followsLang(p, 'site'), true, p)
  for (const p of D.ENGLISH_SITE_PATHS) assert.equal(D.followsLang(p, 'site'), false, p)
  assert.equal(D.followsLang('/produkty/branka', 'shared'), true)
  // the tools on the app host pick the language themselves (lib/quante-lang.ts), nothing is rewritten there
  for (const p of ['/web-eshop', '/qads', '/quante/qads']) assert.equal(D.followsLang(p, 'app'), false, p)
  // every language is pre-rendered
  const layout = read('app/(site)/(web)/l/[lang]/layout.tsx')
  assert.match(layout, /generateStaticParams[\s\S]{0,60}SITE_LANGS/)
  assert.match(layout, /dynamicParams = false/)
})

test('the switcher: four plain links in the bar and the phone menu, works without JavaScript', () => {
  const sw = read('components/cream/LangSwitch.tsx')
  assert.match(sw, /SITE_LANGS\.map/)
  // the public address (never the pre-rendered /l/<lang>/… path) with ?lang=
  assert.match(sw, /const path = usePublicPathname\(\)/)
  assert.match(sw, /href=\{`\$\{path\}\?lang=\$\{l\}`\}/)
  assert.match(sw, /aria-current/)
  const nav = read('components/cream/Nav.tsx')
  assert.match(nav, /<LangSwitch lang=\{lang\} \/>/)
  assert.match(nav, /<LangSwitch lang=\{lang\} row \/>/)
  for (const [l, name] of [['cs', 'Čeština'], ['en', 'English'], ['de', 'Deutsch'], ['ru', 'Русский']]) assert.equal(L.LANG_NAMES[l].label, name)
})

test('the bar, the footer and the founders’ program speak all four languages, in the same shape', async () => {
  const W = await import('../components/cream/words.ts')
  const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v)
  for (const words of [W.NAV, W.FOOT]) for (const l of ['en', 'de', 'ru']) assert.deepEqual(shape(words[l]), shape(words.cs), l)
  assert.doesNotMatch(JSON.stringify([W.NAV, W.FOOT]), /s\.r\.o|IČO|DIČ|USt-IdNr|ИНН|Quante\b/i)
})

test('page language: the website by the choice, its English pages and the app English', () => {
  for (const p of D.ENGLISH_SITE_PATHS) assert.equal(D.pageLang(p), 'en', p)
  for (const p of ['/custom', '/web-eshop', '/obchodni-podminky']) assert.equal(D.pageLang(p), 'cs', p)
  for (const p of ['/qads', '/qbox', '/dashboard', '/terms']) assert.equal(D.pageLang(p), 'en', p)
  // the pre-paint script: ?lang=, then the cookie, else Czech where the choice counts; the path elsewhere
  const run = (pathname, { search = '', cookie = '', hostname = 'assetradigital.agency' } = {}) => {
    const el = { lang: 'cs', setAttribute() {} }
    new Function('location', 'document', LANG_SCRIPT)({ pathname, search, hostname }, { documentElement: el, cookie })
    return el.lang
  }
  assert.equal(run('/', { search: '?lang=de' }), 'de')
  assert.equal(run('/'), 'cs', 'the homepage is Czech by default (owner 2026-12-23)')
  assert.equal(run('/studio', { cookie: 'q_lang=ru' }), 'ru')
  assert.equal(run('/pricing', { cookie: 'q_lang=de' }), 'de', '/pricing follows the choice too')
  assert.equal(run('/pricing'), 'cs')
  assert.equal(run('/custom', { search: '?lang=de' }), 'de')
  assert.equal(run('/web-eshop', { cookie: 'a=1; q_lang=ru' }), 'ru')
  assert.equal(run('/web-eshop', { search: '?lang=en', cookie: 'q_lang=ru' }), 'en')
  assert.equal(run('/web-eshop', { search: '?lang=pl', cookie: 'q_lang=xx' }), 'cs')
  assert.equal(run('/kapsa'), 'cs')
  assert.equal(run('/dashboard', { hostname: 'quantecode.com' }), 'en')
  // the tool pages follow the choice too (2026-12-16: /qads opened English after a Czech homepage)
  assert.equal(run('/qads', { hostname: 'quantecode.com' }), 'cs')
  assert.equal(run('/qads', { hostname: 'quantecode.com', cookie: 'q_lang=de' }), 'de')
  assert.match(read('app/layout.tsx'), /LANG_SCRIPT/)
})

test('the former Quante pages and their English twins are gone and lead to the page that replaced them', () => {
  assert.equal(existsSync(new URL('app/(site)/(quante)', ROOT)), false)
  const O = D.OLD_ADDRESSES
  assert.equal(O['/quante'], '/')
  assert.equal(O['/en'], '/')
  assert.equal(O['/quante/qads'], '/ads')
  assert.equal(O['/en/qads'], '/ads')
  assert.equal(O['/en/for-agencies'], '/agencies')
  assert.match(read('next.config.ts'), /Object\.entries\(OLD_ADDRESSES\)/)
})

test('the sitemap lists every language with its hreflang set', () => {
  const sm = read('app/sitemap.ts')
  assert.match(sm, /SITE_LANGS\.map\(\(l\) => \(\{/)
  assert.match(sm, /alternates: \{ languages: \{ \.\.\.languages, 'x-default': languages\.cs \} \}/)
  assert.doesNotMatch(sm, /'\/en'/)
})
