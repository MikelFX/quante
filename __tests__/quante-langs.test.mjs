// Quante pages in four languages (owner 2026-12-16: „stránka /en se úplně zruší a udělá se klasický
// výběr ruční jazyků… angličtiny, češtiny, němčiny a ruštiny“): one address for every language, the
// visitor's choice in `?lang=` / the q_lang cookie, Czech by default, never by country. The
// translations cover every Czech module in structure, prices come from the same code, <html lang> and
// Content-Language follow the choice, the old /en pages redirect for good.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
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

const M = await import('../content/assetra/modules.ts')
const EN = await import('../content/assetra/modules-en.ts')
const DE = await import('../content/assetra/modules-de.ts')
const RU = await import('../content/assetra/modules-ru.ts')
const L = await import('../lib/site-lang.ts')
const TRANSLATED = { en: EN.MODULES_EN, de: DE.MODULES_DE, ru: RU.MODULES_RU }
const P = await import('../content/assetra/quante-pricing.ts')
const D = await import('../lib/domains.ts')
const { LANG_SCRIPT } = await import('../lib/lang-script.ts')
const { CREDIT_COSTS } = await import('../lib/config.ts')
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

const czech = /[ěščřžůĚŠČŘŽŮ]/

test('every module has copy in every language with the same shape and hand-overs', () => {
  for (const [lang, table] of Object.entries(TRANSLATED)) {
    for (const m of M.modules) {
      const t = table[m.slug]
      assert.ok(t, `${lang} ${m.slug}`)
      assert.equal(t.features.length, m.features.length, `${lang} ${m.slug}`)
      assert.deepEqual(Object.keys(t.links).sort(), m.links.map((l) => l.to).sort(), `${lang} ${m.slug}`)
      assert.equal(!!t.note, !!m.note, `${lang} ${m.slug}`)
      assert.equal(!!t.appLabel, !!m.app, `${lang} ${m.slug}`)
      assert.equal(!!t.badge, !!m.badge, `${lang} ${m.slug}`)
    }
    for (const m of M.modulesFor(lang)) {
      for (const s of [m.short, m.tag, m.lead, m.note ?? '', ...m.features.flatMap((f) => [f.title, f.text]), ...m.links.map((l) => l.text), m.app?.label ?? '']) {
        assert.doesNotMatch(s.replace('Zásilkovna', ''), czech, `${lang} ${m.slug}: ${s}`)
      }
    }
    // status, order and app entries are the Czech data's — the translations only translate
    assert.deepEqual(M.modulesFor(lang).map((m) => [m.slug, m.status, m.app?.href]), M.modules.map((m) => [m.slug, m.status, m.app?.href]), lang)
  }
})

test('flow, start and status line in every language', () => {
  for (const lang of ['en', 'de', 'ru']) {
    assert.deepEqual(M.quanteFlowFor(lang).map((f) => f.slug), M.quanteFlow.map((f) => f.slug), lang)
    assert.deepEqual(M.quanteStartFor(lang).goals.map((g) => [g.goal, g.href]), M.quanteStart.goals.map((g) => [g.goal, g.href]), lang)
    for (const g of M.quanteStartFor(lang).goals) assert.doesNotMatch(g.title + g.text, czech, lang)
    assert.doesNotMatch(M.modulesStatusLine(lang), czech, lang)
  }
  assert.match(M.modulesStatusLine('en'), /^Five modules work and you can use them today\. Qails is in development\.$/)
})

test('prices in every language come from the same code', () => {
  const gen = P.moduleCostsEn('generate').find((c) => c.label === 'Generating a store')
  assert.equal(gen.value, P.creditsEn(CREDIT_COSTS.generate))
  assert.equal(P.quantePricingEn.packs.length, P.quantePricing.packs.length)
  P.quantePricingEn.packs.forEach((p, i) => assert.equal(p.price, P.quantePricing.packs[i].price.replace(',', '.')))
  for (const lang of ['en', 'de', 'ru']) {
    const p = P.quantePricingFor(lang)
    assert.equal(p.costs.length, P.quantePricing.costs.length, lang)
    assert.equal(p.packs.length, P.quantePricing.packs.length, lang)
    for (const slug of ['generate', 'qscan', 'qgent', 'qdit', 'qads', 'qails']) {
      const rows = P.moduleCostsFor(slug, lang)
      assert.equal(rows.length, P.moduleCosts(slug).length, `${lang} ${slug}`)
      // the same numbers as the Czech rows
      rows.forEach((r, i) => assert.deepEqual(r.value.match(/\d+/g), P.moduleCosts(slug)[i].value.match(/\d+/g), `${lang} ${slug} ${r.label}`))
    }
    const table = P.quantePriceTable(lang)
    assert.deepEqual(table.map((g) => g.rows.length), P.quantePriceTable('cs').map((g) => g.rows.length), lang)
  }
  assert.equal(P.creditsFor('ru')(1), '1 кредит')
  assert.equal(P.creditsFor('ru')(3), '3 кредита')
  assert.equal(P.creditsFor('ru')(12), '12 кредитов')
  assert.equal(P.creditsFor('ru')(21), '21 кредит')
  assert.equal(P.creditsFor('de')(10), '10 Credits')
})

test('one address per page: ?lang= for every language but Czech, hreflang for all four', () => {
  assert.deepEqual([...L.SITE_LANGS], ['cs', 'en', 'de', 'ru'])
  assert.equal(L.DEFAULT_LANG, 'cs')
  assert.equal(L.langUrl('/', 'cs'), '/')
  assert.equal(L.langUrl('/', 'de'), '/?lang=de')
  assert.equal(L.langUrl('/quante/qads', 'ru'), '/quante/qads?lang=ru')
  assert.equal(L.langUrl('/quante#cenik', 'en'), '/quante?lang=en#cenik')
  assert.deepEqual(L.langAlternates('/quante/qads'), {
    cs: '/quante/qads', en: '/quante/qads?lang=en', de: '/quante/qads?lang=de', ru: '/quante/qads?lang=ru', 'x-default': '/quante/qads',
  })
  // the choice: ?lang= first, then the cookie, else Czech — never the country or the browser
  assert.equal(L.chooseLang('de', 'ru'), 'de')
  assert.equal(L.chooseLang('DE', null), 'de')
  assert.equal(L.chooseLang('pl', 'ru'), 'ru')
  assert.equal(L.chooseLang(null, 'xx'), 'cs')
  assert.equal(L.chooseLang(undefined, undefined), 'cs')
  // pre-rendered variants
  assert.equal(L.variantPath('/quante', 'de'), '/l/de/quante')
  assert.deepEqual(L.fromVariantPath('/l/ru/quante/qads'), { lang: 'ru', path: '/quante/qads' })
  assert.equal(L.fromVariantPath('/l/pl/quante'), null)
  const seo = read('app/(site)/_components/seo.ts')
  assert.match(seo, /langAlternates\(path\)/)
  assert.match(seo, /const url = langUrl\(path, lang\)[\s\S]*canonical: url, languages: langAlternates\(path\)/)
})

test('the proxy renders the chosen language under the same address and remembers an explicit choice', () => {
  const proxy = read('proxy.ts')
  assert.match(proxy, /const lang = chooseLang\(asked, remembered\)/)
  assert.match(proxy, /variantPath\(path === '\/' && host === 'app' \? '\/quante' : path, lang\)/)
  assert.match(proxy, /NextResponse\.rewrite\(url\)/)
  assert.match(proxy, /Content-Language', lang/)
  assert.match(proxy, /res\.cookies\.set\(LANG_COOKIE, asked/)
  // the internal variants are never a public address
  assert.match(proxy, /NextResponse\.redirect\(new URL\(v && lang \? langUrl\(v\.path, lang\) : '\/', url\), 308\)/)
  // nothing guesses the language from the country or IP
  assert.doesNotMatch(proxy + read('lib/site-lang.ts'), /x-vercel-ip-country|geo\.country|cf-ipcountry/i)
  assert.equal(D.followsLang('/quante/qads', 'app'), true)
  assert.equal(D.followsLang('/', 'app'), true)
  // the AssetraDigital website follows the choice too (its own host), the app's tools not yet
  assert.equal(D.followsLang('/custom', 'site'), true)
  // … except its homepage and pricing, English for everybody (owner 2026-12-22)
  assert.equal(D.followsLang('/', 'site'), false)
  assert.equal(D.followsLang('/pricing', 'site'), false)
  assert.equal(D.followsLang('/web-eshop', 'site'), true)
  assert.equal(D.followsLang('/produkty/qads', 'shared'), true)
  assert.equal(D.followsLang('/web-eshop', 'app'), false)
  assert.equal(D.followsLang('/design', 'site'), false)
  assert.equal(D.followsLang('/qads', 'app'), false)
  // every language is pre-rendered
  const app = fileURLToPath(new URL('app/(site)/(quante)/l/[lang]/quante/', ROOT))
  for (const f of ['page.tsx', '[modul]/page.tsx', 'pro-agentury/page.tsx']) {
    assert.match(readFileSync(join(app, f), 'utf8'), /generateStaticParams[\s\S]{0,40}SITE_LANGS/, f)
    assert.match(readFileSync(join(app, f), 'utf8'), /dynamicParams = false/, f)
  }
})

test('the switcher: four plain links in the bar and the phone menu, works without JavaScript', () => {
  const sw = read('app/(site)/_components/LangSwitch.tsx')
  assert.match(sw, /SITE_LANGS\.map/)
  // the public address (never the pre-rendered /l/<lang>/… path) with ?lang=
  assert.match(sw, /const path = usePublicPathname\(\)/)
  assert.match(sw, /href=\{`\$\{path\}\?lang=\$\{l\}`\}/)
  assert.match(sw, /aria-current/)
  assert.match(read('app/(site)/_components/quante/QuanteHeader.tsx'), /<LangSwitch lang=\{locale\} \/>/)
  for (const [l, name] of [['cs', 'Čeština'], ['en', 'English'], ['de', 'Deutsch'], ['ru', 'Русский']]) assert.equal(L.LANG_NAMES[l].label, name)
})

test('page language: website and Quante pages by the choice, the app English', () => {
  for (const p of ['/', '/pricing']) assert.equal(D.pageLang(p), 'en', p) // app/(home), English for everybody
  for (const p of ['/custom', '/web-eshop', '/obchodni-podminky', '/quante', '/quante/qads']) assert.equal(D.pageLang(p), 'cs', p)
  for (const p of ['/qads', '/qbox', '/dashboard', '/terms']) assert.equal(D.pageLang(p), 'en', p)
  // the pre-paint script: ?lang=, then the cookie, else Czech on the Quante pages; the path elsewhere
  const run = (pathname, { search = '', cookie = '', hostname = 'quantecode.com' } = {}) => {
    const el = { lang: 'en', setAttribute() {} }
    new Function('location', 'document', LANG_SCRIPT)({ pathname, search, hostname }, { documentElement: el, cookie })
    return el.lang
  }
  assert.equal(run('/'), 'cs')
  assert.equal(run('/', { search: '?lang=de' }), 'de')
  assert.equal(run('/quante/qads', { cookie: 'a=1; q_lang=ru' }), 'ru')
  assert.equal(run('/quante/qads', { search: '?lang=en', cookie: 'q_lang=ru' }), 'en')
  assert.equal(run('/quante/qads', { search: '?lang=pl', cookie: 'q_lang=xx' }), 'cs')
  assert.equal(run('/', { hostname: 'assetradigital.agency', search: '?lang=de' }), 'en')
  assert.equal(run('/pricing', { hostname: 'assetradigital.agency', cookie: 'q_lang=cs' }), 'en')
  assert.equal(run('/custom', { hostname: 'assetradigital.agency', search: '?lang=de' }), 'de')
  assert.equal(run('/web-eshop', { hostname: 'assetradigital.agency', cookie: 'q_lang=ru' }), 'ru')
  assert.equal(run('/kapsa', { hostname: 'assetradigital.agency' }), 'cs')
  for (const p of ['/dashboard', '/design']) assert.equal(run(p, { hostname: 'assetradigital.agency' }), D.pageLang(p), p)
  // the tool pages follow the choice too (2026-12-16: /qads opened English after a Czech homepage)
  assert.equal(run('/qads'), 'cs')
  assert.equal(run('/qads', { cookie: 'q_lang=de' }), 'de')
  assert.match(read('app/layout.tsx'), /LANG_SCRIPT/)
})

test('the old English pages are gone and redirect for good to the same page in English', () => {
  for (const f of ['app/(site)/(quante)/en', 'app/(site)/(quante)/quante']) assert.equal(existsSync(new URL(f, ROOT)), false, f)
  const cfg = read('next.config.ts')
  assert.match(cfg, /source: '\/en', destination: `\$\{origin\}\$\{home\}\?lang=en`, statusCode: 301/)
  assert.match(cfg, /source: '\/en\/for-agencies', destination: `\$\{origin\}\/quante\/pro-agentury\?lang=en`, statusCode: 301/)
  assert.match(cfg, /source: '\/en\/:modul', destination: `\$\{origin\}\/quante\/:modul\?lang=en`, statusCode: 301/)
  assert.doesNotMatch(cfg, /QUANTE_EN_PATHS/)
  assert.equal(M.moduleHref({ slug: 'qads' }, 'en'), '/quante/qads')
})

test('the sitemap lists every language with its hreflang set', () => {
  const sm = read('app/sitemap.ts')
  assert.match(sm, /SITE_LANGS\.map\(\(l\) => \(\{/)
  assert.match(sm, /alternates: \{ languages: \{ \.\.\.languages, 'x-default': languages\.cs \} \}/)
  assert.doesNotMatch(sm, /'\/en'/)
})

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

test('every Quante component that has words has all four languages', () => {
  const dir = fileURLToPath(new URL('app/(site)/_components/quante/', ROOT))
  for (const f of walk(dir)) {
    const src = readFileSync(f, 'utf8')
    if (!/^const COPY\b|^const COPY:/m.test(src)) continue
    for (const l of ['cs', 'en', 'de', 'ru']) assert.match(src, new RegExp(`^  ${l}: \\{`, 'm'), `${f}: ${l}`)
  }
})

test('the translations never name a company id, IMCO or the voice provider', () => {
  const files = [
    'content/assetra/modules-de.ts', 'content/assetra/modules-ru.ts', 'content/assetra/quante-pricing-intl.ts',
    'app/(site)/_components/module-visual-de.ts', 'app/(site)/_components/module-visual-ru.ts',
    'app/(site)/_components/quante/ui-copy.ts', 'app/(site)/_components/quante/page-meta.ts', 'lib/quante/qscan-offer.ts',
  ]
  for (const f of files) assert.doesNotMatch(read(f), /s\.r\.o|IČO|DIČ|USt-IdNr|ИНН|IMCO|ElevenLabs/i, f)
})
