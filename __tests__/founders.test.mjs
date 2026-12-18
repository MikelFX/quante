// Founders' program „Prvních 20 obchodů“ (owner 2026-12-18, CLAUDE.md §13zza): the honest „no reviews
// yet“ becomes a program whose counter is real (approved rows in the database), whose stores join the
// overview's strip as the first real references, and whose perk is one config number.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
const M = await import('../lib/founders/model.ts')
const { FOUNDER_COPY } = await import('../lib/founders/copy.ts')
const { APP_PATHS } = await import('../lib/domains.ts')
const { TOOL_PATHS } = await import('../lib/quante-lang.ts')

const ID = '0b6f6d4e-6a43-4c7e-9a7c-3f3e1d2a9b10'

test('seats come from the approved count, clamped, never typed', () => {
  assert.deepEqual(M.seatsFrom(0), { seats: 20, taken: 0, left: 20, full: false })
  assert.deepEqual(M.seatsFrom(7), { seats: 20, taken: 7, left: 13, full: false })
  assert.deepEqual(M.seatsFrom(25), { seats: 20, taken: 20, left: 0, full: true })
  assert.deepEqual(M.seatsFrom(-3), { seats: 20, taken: 0, left: 20, full: false })
  assert.deepEqual(M.seatsFrom(Number.NaN), { seats: 20, taken: 0, left: 20, full: false })
  assert.equal(M.FOUNDERS.seats, 20)
  assert.equal(M.FOUNDERS.perkMonths, 3, 'owner picked 3 months of free hosting (2026-12-18)')
})

test('free months add calendar months to the later of now and the current end', () => {
  const now = Date.UTC(2026, 11, 18, 9, 0)
  assert.equal(new Date(M.addMonths(Date.UTC(2026, 0, 31), 1)).toISOString(), '2026-02-28T00:00:00.000Z', 'clamped, no spill')
  assert.equal(new Date(M.addMonths(Date.UTC(2026, 10, 30), 3)).toISOString(), '2027-02-28T00:00:00.000Z', 'over the year')
  assert.equal(new Date(M.perkEnd('2027-01-10T00:00:00Z', now, 3)).toISOString(), '2027-04-10T00:00:00.000Z', 'a running trial is extended')
  assert.equal(new Date(M.perkEnd('2026-12-01T00:00:00Z', now, 3)).toISOString(), '2027-03-18T09:00:00.000Z', 'an ended one starts from now')
  assert.equal(M.perkEnd(null, now, 3), M.addMonths(now, 3))
  assert.equal(M.perkEnd('nonsense', now, 3), M.addMonths(now, 3))
})

test('an application needs a store, a sentence and the consent to be shown', () => {
  assert.equal(M.parseApplication({ projectId: ID, text: 'Ručně točená keramika z Vysočiny.' }).error, 'consent')
  assert.equal(M.parseApplication({ projectId: 'x', text: 'Ručně točená keramika.', consent: true }).error, 'pick_store')
  assert.equal(M.parseApplication({ projectId: ID, text: 'short', consent: true }).error, 'text')
  assert.equal(M.parseApplication({ projectId: ID, text: 'Ručně točená keramika.', consent: 'yes' }).error, 'consent')
  const ok = M.parseApplication({ projectId: ID.toUpperCase(), text: '  <b>Ručně</b>   točená keramika\u0000 z Vysočiny. ', consent: true, note: 'x'.repeat(2000) })
  assert.ok(ok.ok)
  assert.equal(ok.app.projectId, ID)
  assert.equal(ok.app.text, 'Ručně točená keramika z Vysočiny.')
  assert.ok(ok.app.note.length <= M.LIMITS.note + 1)
})

test('only https store origins pass', () => {
  assert.equal(M.cleanStoreUrl('https://hlina.stores.quantecode.com/products/x?y=1'), 'https://hlina.stores.quantecode.com')
  for (const bad of ['http://a.cz', 'https://user:pw@a.cz', 'https://a.cz:8443', 'https://127.0.0.1', 'javascript:alert(1)', 'https://localhost', 42])
    assert.equal(M.cleanStoreUrl(bad), null, String(bad))
})

test('only approved rows with consent and a real address are shown', () => {
  const row = { status: 'approved', consent_reference: true, store_name: 'HLÍNA', store_url: 'https://hlina.cz', public_text: 'Keramika.', decided_at: '2026-12-18T10:00:00Z' }
  assert.deepEqual(M.publicFounder(row), { name: 'HLÍNA', text: 'Keramika.', url: 'https://hlina.cz', since: '2026-12-18' })
  assert.equal(M.publicFounder({ ...row, status: 'pending' }), null)
  assert.equal(M.publicFounder({ ...row, status: 'withdrawn' }), null)
  assert.equal(M.publicFounder({ ...row, consent_reference: false }), null)
  assert.equal(M.publicFounder({ ...row, store_url: 'http://hlina.cz' }), null)
  assert.equal(M.publicFounder({ ...row, store_name: '<i></i>' }), null)
})

test('admin decisions are validated', () => {
  assert.equal(M.parseDecision({ id: 'nope' }).ok, false)
  assert.equal(M.parseDecision({ id: ID, status: 'withdrawn' }).ok, false)
  assert.equal(M.parseDecision({ id: ID, url: 'http://x.cz' }).ok, false)
  const d = M.parseDecision({ id: ID, status: 'approved', name: ' HLÍNA ', text: 'Keramika z Vysočiny.' })
  assert.ok(d.ok)
  assert.equal(d.name, 'HLÍNA')
})

test('the words exist in all four languages and follow the config numbers', () => {
  const keys = Object.keys(FOUNDER_COPY.cs).sort()
  for (const l of ['en', 'de', 'ru']) assert.deepEqual(Object.keys(FOUNDER_COPY[l]).sort(), keys, l)
  for (const l of ['cs', 'en', 'de', 'ru']) {
    const c = FOUNDER_COPY[l]
    assert.ok(c.title(20).includes('20'), l)
    assert.ok(c.left(13, 20).includes('13') && c.left(13, 20).includes('20'), l)
    assert.ok(c.text(3).includes('3'), `${l}: the perk is named`)
    assert.ok(!c.text(0).includes(' 0 '), `${l}: no perk = not promised`)
    assert.equal(c.gets(0).length + 1, c.gets(3).length, l)
    assert.ok(c.until('1. 4. 2027').includes('1. 4. 2027'), l)
    assert.ok(!/credit|kredit|кредит/i.test(c.text(3) + c.gets(3).join(' ') + c.ruleList.join(' ')), `${l}: the perk is hosting, not credits`)
    assert.deepEqual(Object.keys(c.errors).sort(), Object.keys(FOUNDER_COPY.cs.errors).sort(), l)
  }
  assert.ok(FOUNDER_COPY.cs.text(3).includes('3 měsíce hostingu zdarma'))
  assert.ok(FOUNDER_COPY.cs.text(5).includes('5 měsíců'))
  assert.ok(FOUNDER_COPY.en.text(3).includes('3 months of free hosting'))
  assert.ok(FOUNDER_COPY.de.text(3).includes('3 Monate kostenloses Hosting'))
  assert.ok(FOUNDER_COPY.ru.text(3).includes('3 месяца бесплатного хостинга'))
  // never a company form — there is no company yet (CLAUDE.md §13d)
  assert.ok(!/s\.r\.o\.|IČO|DIČ/.test(read('lib/founders/copy.ts')))
})

test('the overview shows the block from the database and no longer says „no reviews“ in the news', () => {
  const ov = read('app/(site)/_components/quante/QuanteOverview.tsx')
  assert.ok(ov.includes('await loadFounderOverview()'))
  assert.ok(ov.includes('<FoundersBlock locale={locale} data={founders} />'))
  assert.ok(ov.includes('founders={founders.stores}'))
  const news = read('app/(site)/_components/quante/QuanteNews.tsx')
  assert.ok(!/Recenze zákazníků|customer reviews|Kundenbewertungen|Отзывов/.test(news))
  const block = read('app/(site)/_components/quante/FoundersBlock.tsx')
  assert.ok(block.includes('if (!data.setUp) return null'), 'no table = no made-up counter')
  assert.ok(!/\b(20|19|18)\b/.test(block.replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')), 'no typed seat numbers')
  const live = read('app/(site)/_components/quante/LiveStores.tsx')
  assert.ok(live.includes('q-ls-founder') && live.includes('fc.tag(i + 1)'))
  assert.ok(live.includes('!shown.has(s.url)'), 'a founder store is not shown twice')
})

test('the store module reads only approved rows and fails closed', () => {
  const s = read('lib/founders/store.ts')
  assert.ok(s.includes(".eq('status', 'approved')"))
  assert.ok(s.includes('setUp: false'))
  assert.ok(!/select\([^)]*(user_id|note)/.test(s), 'no private columns in the public read')
})

test('routes: signed-in only, own live store, seats re-checked, perk once on approval', () => {
  const r = read('app/api/founders/route.ts')
  assert.ok(r.includes("if (!userId) return err(401, 'sign_in')"))
  assert.ok(r.includes('liveStores(userId)'), 'only the caller’s own live store')
  assert.ok(r.includes("err(409, 'full')"))
  assert.ok(r.includes("revalidatePath('/l/[lang]/quante', 'page')"))
  assert.ok(!/grantCredits|debit/.test(r), 'applying never touches credits')
  const a = read('app/api/admin/founders/route.ts')
  assert.ok(a.includes('requireAdmin()'))
  assert.ok(a.includes("rpc('founder_decide'"))
  assert.ok(!a.includes('grantCredits'), 'the perk is hosting, not credits')
  assert.ok(a.includes(".is('perk_granted_at', null)"), 'claimed once before it is given')
  assert.ok(a.includes("update({ perk_granted_at: null }).eq('id', row.id).eq('perk_granted_at', claimedAt)"), 'a failed grant releases the claim')
  const k = read('lib/founders/perk.ts')
  assert.ok(k.includes(".eq('hosting_trial_ends_at', before)"), 'compare-and-set on the free period')
  assert.ok(k.includes("proration_behavior: 'none'") && k.includes('trial_end'), 'a paid subscription skips the free months')
  assert.ok(k.includes(".eq('hosting_trial_ends_at', until)"), 'put back when Stripe refuses')
  assert.ok(!/checkout|paymentIntents|invoices\.create/.test(k), 'takes no payment')
  assert.ok(read('app/(app)/admin/page.tsx').includes('<FoundersAdmin />'))
})

test('the migration: RLS, no browser grants, one open application, seats locked', () => {
  const sql = read('supabase/migration-founders.sql')
  assert.ok(sql.includes('enable row level security'))
  assert.ok(sql.includes('revoke all on public.founder_applications from anon, authenticated'))
  assert.ok(sql.includes("where status in ('pending', 'approved')"))
  assert.ok(sql.includes('pg_advisory_xact_lock'))
  assert.ok(sql.includes('if taken >= p_seats then'))
  assert.ok(sql.includes('revoke all on function public.founder_decide'))
})

test('/founders is an app page in the chosen language', () => {
  assert.ok(APP_PATHS.includes('/founders'))
  assert.ok(TOOL_PATHS.includes('/founders'))
  assert.ok(read('app/sitemap.ts').includes("path: '/founders'"))
  assert.ok(read('app/founders/page.tsx').includes('pickSiteLang'))
  const c = read('app/founders/FoundersClient.tsx')
  assert.ok(c.includes('className="ad hr qz-root"') && c.includes('hq'), 'Hrana glass')
  assert.ok(c.includes('FOUNDER_COPY[locale]'))
})

test('styles: scoped, square, tokens only', () => {
  const page = read('app/founders/founders.css')
  for (const rule of page.split('}').map((r) => r.trim()).filter((r) => r && !r.startsWith('/*') && !r.startsWith('@media'))) {
    const sel = rule.split('{')[0].replace(/\/\*[\s\S]*?\*\//g, '').trim()
    if (sel) assert.ok(sel.split(',').every((s) => s.trim().startsWith('.ad.hr .hq.fdp')), sel)
  }
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(\d/i.test(page), 'no colour literals')
  const h = read('packages/ui/styles/hrana.css')
  const block = h.slice(h.indexOf('„Prvních 20 obchodů“'))
  assert.ok(block.includes('.ad.hr .q-fd'))
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(\d|border-radius:\s*[1-9]/i.test(block), 'tokens only, square')
})
