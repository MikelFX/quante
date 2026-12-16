// The owner's second review of quantecode.com/ (2026-12-10, CLAUDE.md §13zm): one language from the
// overview through /start, one header on the tool pages, the pricing calculator from the charging
// code, and the 20 Qgent agents as tiles + share image.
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
const L = await import('../lib/quante-lang.ts')
const C = await import('../lib/quante-calc.ts')
const { CREDIT_COSTS } = await import('../lib/config.ts')
const { CREDIT_PACKS, packStandardCredits } = await import('../lib/credit-packs.ts')
const { computeGeneratorCost } = await import('../lib/qads/pricing.ts')
const { START_COPY } = await import('../app/start/copy.ts')
const { AGENT_TILES } = await import('../lib/qgent/swarm/tiles.ts')
const { SWARM_AGENTS } = await import('../lib/qgent/swarm/agents.ts')

test('language: query, then the cookie the Quante pages set, then the browser', () => {
  assert.equal(L.pickLang({ query: 'en', cookie: 'cs', acceptLanguage: 'cs' }), 'en')
  assert.equal(L.pickLang({ cookie: 'cs', acceptLanguage: 'en-US' }), 'cs')
  // never guessed from the browser (owner 2026-12-16): no choice = Czech, like quantecode.com/
  assert.equal(L.pickLang({ acceptLanguage: 'en-US,en;q=0.9' }), 'cs')
  assert.equal(L.pickLang({ acceptLanguage: 'de-DE' }), 'cs')
  assert.equal(L.pickLang({ query: 'xx', cookie: 'yy' }), L.pickLang({}))
  // German and Russian (the Quante pages' languages since 2026-12-16) read the app in English for now
  assert.equal(L.pickLang({ query: 'de', acceptLanguage: 'cs' }), 'en')
  assert.equal(L.pickLang({ cookie: 'ru', acceptLanguage: 'cs' }), 'en')
  const c = L.langCookieString('cs', true)
  assert.match(c, /^q_lang=cs; /)
  assert.match(c, /Max-Age=31536000/)
  assert.match(c, /SameSite=Lax/)
  assert.match(c, /Secure/)
  // The Quante layout remembers its language (every language, lib/site-lang.ts); the cookie is on the cookie page.
  assert.ok(read('app/(site)/(quante)/l/[lang]/quante/layout.tsx').includes('<LangMemo lang={lang}'))
  assert.ok(read('app/(marketing)/cookies/page.tsx').includes('q_lang'))
  assert.ok(read('app/start/page.tsx').includes('pickSiteLang('))
  // /start, the tool pages' header, the consent bar and the app's offer bar speak all four (2026-12-16)
  assert.equal(L.pickSiteLang({ query: 'de', cookie: 'cs' }), 'de')
  assert.equal(L.pickSiteLang({ cookie: 'ru', acceptLanguage: 'cs' }), 'ru')
  assert.equal(L.pickSiteLang({ query: 'xx', acceptLanguage: 'cs-CZ' }), 'cs')
  assert.equal(L.pickSiteLang({ acceptLanguage: 'en-US' }), 'cs')
  // <html lang> on the tool pages follows the choice too, and links to the other domain carry it
  const S = read('lib/lang-script.ts')
  assert.ok(S.includes('TOOL_PATHS') && S.includes('data-lang-picked'))
  assert.ok(read('app/layout.tsx').includes('<LangCarry />'))
  assert.equal(L.toQuanteLang('de'), 'en')
  assert.equal(L.siteLangFromCookie('a=1; q_lang=ru'), 'ru')
  for (const f of ['app/qads/page.tsx', 'app/qscan/page.tsx', 'app/qgent/page.tsx']) {
    const src = read(f)
    assert.ok(src.includes('pickSiteLang(') && src.includes('toQuanteLang(navLang)') && src.includes('q.lang'), f)
  }
  assert.ok(read('components/useToolLang.ts').includes('siteLangFromCookie'))
  const ann = read('components/AnnouncementBanner.tsx')
  for (const l of ['cs', 'en', 'de', 'ru']) assert.match(ann, new RegExp(`\\n  ${l}: \\{ credits:`), l)
})

test('/start: every word in all four languages, the same keys, no English left in Czech', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort()
  for (const l of ['en', 'de', 'ru']) assert.deepEqual(keys(START_COPY.cs), keys(START_COPY[l]), l)
  assert.match(START_COPY.ru.titles[0], /[а-я]/i)
  assert.match(START_COPY.ru.account(12), /12 кредитов/)
  assert.match(START_COPY.de.account(12), /12 Credits/)
  for (const l of ['de', 'ru']) assert.ok(!/What describes you best|Co vás/i.test(JSON.stringify(START_COPY[l])), l)
  assert.match(START_COPY.cs.titles[0], /[áéíóúůýčďěňřšťž]/i)
  assert.ok(!/What describes you best/i.test(JSON.stringify(START_COPY.cs)))
  const client = read('app/start/StartClient.tsx')
  assert.ok(client.includes('START_COPY[locale]'))
  assert.ok(!client.includes('What describes you best'))
})

test('tool pages share the Quante header (one nav, language switch kept in the cookie)', () => {
  for (const f of ['app/qscan/QscanClient.tsx', 'app/qgent/QgentSwarmClient.tsx']) {
    const src = read(f)
    assert.ok(src.includes('<QuanteTopNav'), f)
    assert.ok(!src.includes('<PublicNav'), f)
  }
  // /qads sits inside the Hrana root itself (§13zs), so it renders the header directly.
  const qads = read('app/qads/QadsGeneratorClient.tsx')
  assert.ok(qads.includes('<QuanteHeader') && qads.includes('<LangMemo'))
  assert.ok(!qads.includes('<PublicNav'))
  const header = read('app/(site)/_components/quante/QuanteHeader.tsx')
  assert.ok(header.includes('<LangSwitch lang={locale} />'))
  assert.ok(read('app/(site)/_components/LangSwitch.tsx').includes('siteLangCookieString'))
  for (const id of ['moduly', 'cenik', 'obchody']) assert.ok(header.includes(`to('${id}')`), id)
})

test('calculator: every credit comes from the charging code', () => {
  const r = C.calculate({ stores: 1, edits: 5, photos: 0, videos: 3, videoSeconds: 5, videoQuality: 'final', reviews: 1, useFree: true })
  const video = computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: 5, videoQuality: 'final' }).totalCredits
  const expect = CREDIT_COSTS.generate + 5 * CREDIT_COSTS.iterate + 3 * video + CREDIT_COSTS.qgent_swarm
  assert.equal(r.total, expect)
  assert.equal(r.free, CREDIT_COSTS.welcome_grant)
  assert.equal(r.need, expect - CREDIT_COSTS.welcome_grant)
  // Photos: one generation's preparation + one credit each, as Qads charges.
  for (const n of [1, 2, 3, 4]) {
    assert.equal(C.photoCredits(n), computeGeneratorCost({ outputTypes: ['image'], formats: ['9:16'], variantsPerFormat: n, videoDurationSeconds: 0 }).totalCredits)
  }
  assert.equal(C.photoCredits(17), C.photoCredits(16) + C.photoCredits(1))
  assert.equal(C.calculate({ stores: 1, useFree: true }).need, Math.max(0, CREDIT_COSTS.generate - CREDIT_COSTS.welcome_grant))
  // The pack covers what is needed and is the cheapest single kind.
  const p = r.pack
  assert.ok(p && p.credits >= r.need)
  for (const pk of CREDIT_PACKS) {
    const n = Math.ceil(r.need / packStandardCredits(pk))
    assert.ok(n * pk.priceCents >= p.priceCents, pk.id)
  }
  // Nothing to buy → no pack; inputs are clamped.
  assert.equal(C.calculate({ edits: 2 }).pack, null)
  assert.equal(C.cleanCalc({ stores: 999, videoSeconds: 7 }).stores, C.CALC_LIMITS.stores)
  assert.equal(C.cleanCalc({ videoSeconds: 7 }).videoSeconds, 5)
  // No price typed into the UI.
  const ui = read('app/(site)/_components/quante/PriceCalc.tsx')
  assert.ok(!/\$\s?\d|\d+\s?USD|\d+\s?kreditů/.test(ui.replace(/\$\{[^}]*\}/g, '')))
})

test('Qgent: a tile for every agent in order, rule findings quote the checks', () => {
  assert.deepEqual(AGENT_TILES.map((t) => t.id), SWARM_AGENTS.map((a) => a.id))
  const checks = read('lib/qgent/swarm/checks.ts')
  // A check title with its ${count} turned into a number pattern.
  const titles = [...checks.matchAll(/title: \{ cs: (['`])(.+?)\1, en: (['`])(.+?)\3 \}/g)].map((m) => ({ cs: m[2], en: m[4] }))
  const re = (s) => new RegExp('^' + s.split(/\$\{[^}]+\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\d+') + '$')
  for (const t of AGENT_TILES) {
    assert.ok(t.role.cs && t.role.en && t.finding.cs && t.finding.en, t.id)
    assert.ok(t.finding.cs.length <= 60 && t.finding.en.length <= 75, t.id)
    if (t.source !== 'rule') continue
    assert.ok(titles.some((x) => re(x.cs).test(t.finding.cs) && re(x.en).test(t.finding.en)), `${t.id}: ${t.finding.cs}`)
  }
  // Rule-checked agents are the ones the free checks know.
  const ruleAgents = new Set([...checks.matchAll(/agent: '([a-z]+)'/g)].map((m) => m[1]))
  for (const t of AGENT_TILES) if (t.source === 'ai') assert.ok(!ruleAgents.has(t.id), `${t.id} has a real check`)
  // Shown on the Qgent page and as its share image in both languages.
  assert.ok(read('app/(site)/_components/quante/ModulePage.tsx').includes("m.slug === 'qgent'"))
  assert.ok(existsSync(new URL('app/(site)/og/qgent/route.tsx', ROOT)) && existsSync(new URL('app/(site)/og/qgent/en/route.tsx', ROOT)))
  assert.ok(read('app/(site)/(quante)/l/[lang]/quante/[modul]/page.tsx').includes('qgentOgImageFor(lang)'))
})

test('the Qscan bar (in place of the audit panel) never opens its note by itself', () => {
  const src = read('app/(site)/_components/qscan-offer/QscanOffer.tsx')
  const show = src.slice(src.indexOf('const show = () =>'), src.indexOf('const check ='))
  assert.match(show, /'bar'/)
  assert.doesNotMatch(show, /'open'/)
})

test('tool pages: the consent bar and the announcement bar speak the remembered language', async () => {
  const { consentCopy } = await import('../lib/marketing-pixel.ts')
  assert.equal(consentCopy('/start', 'cs').accept, 'Povolit marketing')
  assert.equal(consentCopy('/start').accept, 'Allow marketing')
  assert.equal(L.langFromCookie('a=1; q_lang=cs; b=2'), 'cs')
  assert.equal(L.langFromCookie('q_lang=de'), 'en')
  assert.equal(L.langFromCookie('q_lang=pl'), null)
  assert.ok(L.isToolPath('/qads') && L.isToolPath('/start') && !L.isToolPath('/dashboard') && !L.isToolPath('/qadsx'))
  assert.ok(read('components/consent/MarketingConsent.tsx').includes('useToolLang('))
  assert.ok(read('components/AnnouncementBanner.tsx').includes('useToolLang('))
  // The tool pages write the language they show, so their chrome follows it.
  assert.ok(read('components/public/QuanteTopNav.tsx').includes('<LangMemo'))
  assert.ok(read('app/start/StartClient.tsx').includes('<LangMemo'))
})
