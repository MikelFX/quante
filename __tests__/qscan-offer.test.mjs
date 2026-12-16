// „Qscan zdarma“ in place of the audit panel (owner 2026-12-16): one floating piece per site —
// the Qscan address bar on the Quante pages, only the Qgent button on the AssetraDigital website.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const O = await import('../lib/quante/qscan-offer.ts')
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const NOW = Date.UTC(2026, 11, 16, 9)

test('the address: public web addresses only, normalised the way Qscan reads them', () => {
  assert.equal(O.offerUrl('  Obchod.CZ '), 'https://obchod.cz/')
  assert.equal(O.offerUrl('http://shop.priklad.cz/boty#x'), 'http://shop.priklad.cz/boty')
  for (const bad of ['', 'localhost', 'http://10.0.0.1', 'intranet', 'https://a.cz:8080', 'javascript:alert(1)', 'ftp://x.cz', 'https://u:p@x.cz']) {
    assert.equal(O.offerUrl(bad), null, bad)
  }
})

test('the hand-off: valid only with the rights confirmed, a good address and while fresh', () => {
  const raw = O.encodeGo('https://obchod.cz/', NOW)
  assert.deepEqual(O.parseGo(raw, NOW + 60_000), { url: 'https://obchod.cz/', rights: true, at: NOW })
  assert.equal(O.parseGo(raw, NOW + O.QSCAN_GO_TTL_MS + 1), null, 'too old')
  assert.equal(O.parseGo(O.encodeGo('https://obchod.cz/', NOW + 3_600_000), NOW), null, 'from the future')
  assert.equal(O.parseGo(JSON.stringify({ url: 'https://obchod.cz/', rights: false, at: NOW }), NOW), null)
  assert.equal(O.parseGo(JSON.stringify({ url: 'http://127.0.0.1', rights: true, at: NOW }), NOW), null)
  assert.equal(O.parseGo('{', NOW), null)
  assert.equal(O.parseGo(null, NOW), null)
})

test('copy: the same keys in every language, the scan is free, no agency offer, no company ids', () => {
  for (const l of ['en', 'de', 'ru']) assert.deepEqual(Object.keys(O.OFFER_COPY.cs).sort(), Object.keys(O.OFFER_COPY[l]).sort(), l)
  assert.match(O.OFFER_COPY.cs.go, /zdarma/)
  assert.match(O.OFFER_COPY.en.go, /free/)
  const all = JSON.stringify(O.OFFER_COPY)
  assert.doesNotMatch(all, /audit|ukázk[ua] e-mail|s\.r\.o|IČO|DIČ/i)
  // the page's <html lang> (set before paint from ?lang= / the q_lang cookie)
  for (const l of ['en', 'de', 'ru']) assert.equal(O.offerLang(l), l)
  assert.equal(O.offerLang('cs'), 'cs')
  assert.equal(O.offerLang(''), 'cs')
  assert.equal(O.offerLang('pl'), 'cs')
})

test('one floating piece per site: Qscan bar only on the Quante pages, Qgent alone on the website', () => {
  const layout = read('app/(site)/layout.tsx')
  assert.match(layout, /<QscanOffer \/>/)
  assert.doesNotMatch(layout, /AuditOffer|QadsLaunchPanel/)
  for (const gone of ['app/(site)/_components/audit/AuditOffer.tsx', 'app/(site)/audit-offer.css', 'app/(site)/_components/qads-launch/QadsLaunchPanel.tsx']) {
    assert.equal(existsSync(new URL('../' + gone, import.meta.url)), false, gone)
  }
  const offer = read('app/(site)/_components/qscan-offer/QscanOffer.tsx')
  assert.match(offer, /isQuantePath\(pathname\) \|\| \(pathname === '\/' && appRoot\)/, 'quantecode.com/ (the rewritten overview) too')
  assert.match(offer, /hostKind\(location\.hostname\) === 'app'/)
  assert.match(read('app/(site)/(web)/l/[lang]/layout.tsx'), /<QgentWidget \/>/)
  // no other component under (site) floats itself on the page
  assert.doesNotMatch(read('app/(site)/site.css'), /\.ql\b|ad-ql-/)
  assert.doesNotMatch(read('packages/ui/styles/hrana.css'), /\.au-|\.au\b|\.ql\b/)
})

test('the scan starts on /qscan only from the sessionStorage hand-off, never from the address', () => {
  const offer = read('app/(site)/_components/qscan-offer/QscanOffer.tsx')
  assert.match(offer, /sessionStorage\.setItem\(QSCAN_GO_KEY, encodeGo\(/)
  assert.match(offer, /appHref\(`\/qscan\?url=\$\{encodeURIComponent\(u\)\}`\)/)
  assert.match(offer, /if \(!rights\)/, 'the rights box is required before handing off')
  const client = read('app/qscan/QscanClient.tsx')
  assert.match(client, /parseGo\(sessionStorage\.getItem\(QSCAN_GO_KEY\)/)
  // ?url= still only fills the field
  assert.match(client, /get\('url'\)\s*\n\s*if \(asked\) setUrl\(/)
  // signed out: sign in once, then the hand-off continues; never a second automatic redirect
  assert.match(client, /if \(sessionStorage\.getItem\(QSCAN_GO_SIGNIN_KEY\)\) return/)
  assert.match(client, /void startScan\(\)/)
})

test('qscan-offer.css: scoped under .ad.hr, keyframes ad-qso-*, tokens only (one shared warning colour)', () => {
  const css = read('app/(site)/qscan-offer.css').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of css.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)) {
    for (const s of m[2].replace(/\([^()]*\)/g, '()').split(',').map((x) => x.trim())) {
      if (/^(from|to|\d+(\.\d+)?%)$/.test(s)) continue
      assert.ok(s.includes('.ad.hr'), `unscoped selector: ${s}`)
    }
  }
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)/g)) assert.match(m[1], /^ad-qso-/)
  const hexes = new Set(css.match(/#[0-9a-f]{3,8}\b/gi) ?? [])
  assert.deepEqual([...hexes].filter((h) => h.toLowerCase() !== '#f0a73a'), [])
  // every var() it reads exists in hrana.css (or is its own --qso-* / the shared site tokens)
  const hr = read('packages/ui/styles/hrana.css') + read('packages/ui/styles/assetra.css')
  for (const [, v] of css.matchAll(/var\((--[\w-]+)/g)) {
    if (v.startsWith('--qso-')) continue
    assert.ok(hr.includes(v + ':'), `undefined token ${v}`)
  }
})
