// assetradigital.agency, owner's five points (2026-12-21): the web offer near the top, the free
// website check, the page language in the HTML. Strip: product-names.test.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const { pageChecks, copyrightYear, displayAddress, auditLink, STALE_YEARS } = await import('../lib/assetra/web-audit.ts')

const OLD = `<html><head><title>Brusírna</title><meta name="keywords" content="x"></head>
<body><table><tr><td>Vítejte</td></tr></table><div>© 2009 - 2016 Brusírna, všechna práva vyhrazena</div></body></html>`
const NEW = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Firma</title><meta name="description" content="Broušení nástrojů pro dřevo a kov, rozvoz jednou týdně."></head>
<body><footer>&copy; 2026 Firma</footer><script>var y="© 1999"</script></body></html>`

test('page facts read from the HTML only', () => {
  const old = Object.fromEntries(pageChecks(OLD, 'http://brusirna.cz/', 2026).map((c) => [c.id, c]))
  assert.equal(old.https.ok, false)
  assert.equal(old.viewport.ok, false)
  assert.equal(old.title.ok, true)
  assert.equal(old.description.ok, false)
  assert.deepEqual(old.year, { id: 'year', ok: false, year: 2016 })
  const fresh = pageChecks(NEW, 'https://firma.cz/', 2026)
  assert.ok(fresh.every((c) => c.ok), JSON.stringify(fresh))
  assert.equal(fresh.find((c) => c.id === 'year').year, 2026)
})

test('the copyright year: ranges count by their end, scripts and impossible years are ignored', () => {
  assert.equal(copyrightYear('<p>Copyright 2015–2019</p>', 2026), 2019)
  assert.equal(copyrightYear('<script>"© 2010"</script><p>(c) 2024</p>', 2026), 2024)
  assert.equal(copyrightYear('<p>© 2099</p>', 2026), null)
  assert.equal(copyrightYear('<p>Založeno 1990</p>', 2026), null)
  assert.ok(STALE_YEARS >= 1)
  // no year on the page = no claim about it
  assert.ok(!pageChecks('<title>x</title>', 'https://a.cz/', 2026).some((c) => c.id === 'year'))
})

test('the outreach link opens the homepage with the check running', () => {
  assert.equal(displayAddress('https://www.bortex.cz/'), 'bortex.cz')
  assert.equal(displayAddress('http://firma.cz/o-nas/'), 'firma.cz/o-nas')
  assert.equal(auditLink('https://assetradigital.agency/', 'https://www.firma.cz/'), 'https://assetradigital.agency/custom?web=firma.cz#audit')
  const ui = read('app/(site)/_components/pro/WebAudit.tsx')
  assert.match(ui, /get\('web'\)/)
  assert.match(ui, /id="audit"/)
  assert.match(ui, /via="audit"/)
})

test('the API is public but guarded, reads through the Qscan fetcher and stores nothing', async () => {
  const r = read('app/api/web-audit/route.ts')
  assert.match(r, /isBot\('web-audit'\)/)
  assert.match(r, /normalizeScanUrl/)
  assert.match(r, /scanFetch\(/)
  assert.match(r, /mobileReport\(/)
  assert.match(r, /rateLimit\(`web-audit-speed:\$\{ip\}`/)
  assert.doesNotMatch(r, /supabase|insert\(/)
  assert.match(read('instrumentation-client.ts'), /path: '\/api\/web-audit', method: 'POST'/)
  const { leadSource } = await import('../lib/assetra/lead.ts').catch(() => ({}))
  if (leadSource) assert.equal(leadSource('audit'), 'audit')
})

test('the web offer sits right under the product names, prices from site.ts only', () => {
  const page = read('app/(site)/(web)/l/[lang]/custom/page.tsx')
  const order = ['<AiHero />', '<ProductNames />', '<AiWebOffer />', '<AiServices />'].map((x) => page.indexOf(x))
  assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), String(order))
  const s = read('app/(site)/_components/ai/sections.tsx')
  assert.match(s, /function HeroWebPrice\(\)[\s\S]*renewalPrices\('Web'\)/)
  assert.match(s, /<HeroWebPrice \/>/)
  const services = s.slice(s.indexOf('export function AiServices'), s.indexOf('export function AiPackages'))
  assert.doesNotMatch(services, /RenewalCard/)
  assert.doesNotMatch(s.slice(s.indexOf('function HeroWebPrice'), s.indexOf('/** „Nový web místo zastaralého“ + the free')), /\d{3}/, 'no typed price')
})

test('the HTML says en before any script runs (the homepage is English since 2026-12-22)', () => {
  assert.match(read('app/layout.tsx'), /<html\s+lang="en"/)
})
