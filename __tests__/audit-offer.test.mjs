// „Audit zdarma + ukázka“: validation, where the panel shows, the notification e-mail, admin updates,
// and the wiring (BotID, layout, CSS isolation).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const A = await import('../lib/assetra/audit.ts')
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

const ok = { url: 'pekarna-lipova.cz', email: 'Jana@Pekarna.cz', consent: true, company: '', lang: 'cs', page: '/web-eshop', ms: 9000 }

test('a normal request passes, the address is normalised and the e-mail lower-cased', () => {
  const r = A.checkAudit(ok)
  assert.equal(r.ok, true)
  assert.equal(r.spam, false)
  assert.deepEqual(r.audit, { url: 'https://pekarna-lipova.cz/', email: 'jana@pekarna.cz', lang: 'cs', page: '/web-eshop' })
})

test('addresses: tracking query and hash dropped, http kept, path kept', () => {
  assert.equal(A.auditUrl('http://shop.example.cz/kategorie/boty?utm_source=x#top'.replace('example.', 'priklad.')), 'http://shop.priklad.cz/kategorie/boty')
  assert.equal(A.auditUrl('  https://WWW.Obchod.CZ  '), 'https://www.obchod.cz/')
})

test('private, internal, odd-port and broken addresses are refused with a field and a message', () => {
  for (const url of ['', 'localhost', 'http://127.0.0.1', 'http://10.0.0.1/admin', 'intranet', 'printer.local', 'https://a.cz:8080', 'javascript:alert(1)', 'ftp://x.cz', 'https://user:pw@x.cz', 'two words.cz']) {
    const r = A.checkAudit({ ...ok, url })
    assert.equal(r.ok, false, url)
    assert.equal(r.field, 'url', url)
    assert.match(r.error, /[ěščřžýáíéů]/)
  }
})

test('a broken e-mail or a missing consent is refused (English copy on English pages)', () => {
  assert.equal(A.checkAudit({ ...ok, email: 'jana@' }).field, 'email')
  const r = A.checkAudit({ ...ok, consent: 'true', lang: 'en' })
  assert.equal(r.field, 'consent')
  assert.equal(r.error, A.AUDIT_COPY.en.errConsent)
})

test('honeypot or a too-fast submit is spam (fake success, nothing stored)', () => {
  assert.deepEqual(A.checkAudit({ ...ok, company: 'ACME' }), { ok: true, spam: true })
  assert.deepEqual(A.checkAudit({ ...ok, ms: A.AUDIT_MIN_FILL_MS - 1 }), { ok: true, spam: true })
  assert.deepEqual(A.checkAudit(null), { ok: true, spam: true })
})

test('the page is only ever a local path', () => {
  assert.equal(A.checkAudit({ ...ok, page: '//evil.cz/x' }).audit.page, '/')
  assert.equal(A.checkAudit({ ...ok, page: 'https://evil.cz' }).audit.page, '/')
})

test('language and auto-open rules', () => {
  assert.equal(A.auditLang('/en'), 'en')
  assert.equal(A.auditLang('/en/qads'), 'en')
  assert.equal(A.auditLang('/english'), 'cs')
  assert.equal(A.auditLang('/quante'), 'cs')
  assert.equal(A.auditAutoOpen('/'), true)
  assert.equal(A.auditAutoOpen('/web-eshop'), true)
  assert.equal(A.auditAutoOpen('/ochrana-osobnich-udaju'), false)
  assert.equal(A.auditAutoOpen('/obchodni-podminky/'), false)
})

test('both languages have the same keys and the owner\'s promise in the lead', () => {
  assert.deepEqual(Object.keys(A.AUDIT_COPY.cs).sort(), Object.keys(A.AUDIT_COPY.en).sort())
  assert.match(A.AUDIT_COPY.cs.lead, /web nebo e-shop/)
  assert.match(A.AUDIT_COPY.cs.lead, /obratem/)
  assert.match(A.AUDIT_COPY.cs.lead, /vypadat lépe/)
  // no company identifiers until the business exists (CLAUDE.md §13d)
  assert.doesNotMatch(JSON.stringify(A.AUDIT_COPY), /s\.r\.o|IČO|DIČ/)
})

test('the notification escapes everything and links Qscan', () => {
  const a = { url: 'https://x.cz/<b>', email: 'a"b@x.cz', lang: 'cs', page: '/"><script>' }
  const html = A.auditEmailHtml(a, { id: 'i<d', stored: false, at: new Date('2026-12-01T08:00:00Z'), host: 'assetradigital.agency', scanHref: 'https://quantecode.com/qscan?url=https%3A%2F%2Fx.cz' })
  assert.doesNotMatch(html, /<script>|<b>|a"b/)
  assert.match(html, /qscan\?url=/)
  assert.match(html, /neuloženo v databázi/)
  assert.equal(A.auditSubject({ ...a, url: 'https://www.obchod.cz/' }), 'Audit zdarma: obchod.cz · a"b@x.cz')
})

test('admin updates: known statuses only, sample link https only', () => {
  const id = '3f2504e0-4f89-11d3-9a0c-0305e82c3301'
  assert.equal(A.parseAuditUpdate({ id, status: 'nope' }).ok, false)
  assert.equal(A.parseAuditUpdate({ id: 'x', status: 'sent' }).ok, false)
  assert.equal(A.parseAuditUpdate({ id, sampleUrl: 'http://x.cz' }).ok, false)
  assert.equal(A.parseAuditUpdate({ id, sampleUrl: 'javascript:alert(1)' }).ok, false)
  const sent = A.parseAuditUpdate({ id, status: 'sent' })
  assert.equal(sent.ok, true)
  assert.ok(sent.update.sent_at)
  assert.equal('sent_at' in A.parseAuditUpdate({ id, status: 'building' }).update, false)
  assert.equal(A.parseAuditUpdate({ id, sampleUrl: '' }).update.sample_url, null)
  assert.equal(A.parseAuditUpdate({ id }).ok, false)
})

test('wiring: BotID protects the route, the layout mounts the panel, the route never mails the visitor', () => {
  assert.match(read('instrumentation-client.ts'), /path: '\/api\/audit', method: 'POST'/)
  assert.match(read('app/api/audit/route.ts'), /isBot\('audit'\)/)
  assert.match(read('app/(site)/layout.tsx'), /<AuditOffer \/>/)
  const route = read('app/api/audit/route.ts')
  // the only sendEmail goes to LEAD_NOTIFY_EMAIL; the visitor is only ever Reply-To
  assert.equal((route.match(/sendEmail\(/g) ?? []).length, 1)
  assert.match(route, /sendEmail\(\s*to,/)
})

test('audit-offer.css: every rule under .ad, keyframes prefixed ad-au-, no hex colours except the shared warning', () => {
  const css = read('app/(site)/audit-offer.css').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of css.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)) {
    for (const s of m[2].split(',').map((x) => x.trim())) {
      if (/^(from|to|\d+(\.\d+)?%)$/.test(s)) continue
      assert.ok(s.includes('.ad'), `unscoped selector: ${s}`)
    }
  }
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)/g)) assert.match(m[1], /^ad-au-/)
  const hexes = new Set(css.match(/#[0-9a-f]{3,8}\b/gi) ?? [])
  assert.deepEqual([...hexes].filter((h) => h.toLowerCase() !== '#f0a73a'), [])
})

test('the panel never opens by itself, on a computer either (owner 2026-12-10)', () => {
  const src = readFileSync(new URL('../app/(site)/_components/audit/AuditOffer.tsx', import.meta.url), 'utf8')
  const show = src.slice(src.indexOf('const show = () =>'), src.indexOf('const schedule ='))
  assert.match(show, /'teaser'/)
  assert.doesNotMatch(show, /'open'/)
})
