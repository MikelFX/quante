// Content Creator — the design library (lib/creator/library.ts, market.ts) against an in-memory
// database: who may use a design, what a buyer pays, what its author gets and when, ratings, and what
// happens to the money when the operator takes a design down.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
const js = (s) => `data:text/javascript,${encodeURIComponent(s)}`
// Credits as a ledger with the real functions' rules: one debit, one refund and one grant per reference.
const CREDITS = js(`
export const debitCredits = async (u, n, reason, ref) => { const L = globalThis.__led; const have = L.filter((r) => r.u === u).reduce((a, r) => a + r.n, 0)
  if (have < n) return { ok: false, error: 'insufficient_credits', balance: have }
  L.push({ u, n: -n, reason, ref }); return { ok: true, balance: have - n } }
export const grantCredits = async (u, n, reason, ref) => { const L = globalThis.__led; if (!L.some((r) => r.reason === reason && r.ref === ref)) L.push({ u, n, reason, ref }); return { ok: true, balance: 0 } }
export const refundDebit = async (u, ref, debit, reason) => { const L = globalThis.__led; const d = L.find((r) => r.u === u && r.ref === ref && r.reason === debit); if (d && !L.some((r) => r.reason === reason && r.ref === ref)) L.push({ u, n: -d.n, reason, ref }); return { ok: true, refunded: 0 } }`)
const SWAP = {
  'server-only': js(''),
  '@/lib/supabase/admin': new URL('fakes/supabase-admin.mjs', import.meta.url).href,
  '@/lib/credits': CREDITS,
  '@/lib/qbox/store': js('export const hasPaidPurchase = async (u) => globalThis.__bought.has(u)'),
}
registerHooks({
  resolve(spec, ctx, next) {
    if (SWAP[spec]) return next(SWAP[spec], ctx)
    if (spec === './asset-store' && ctx.parentURL?.includes('/lib/creator/')) return next(js('export const KIT_BUCKET = "creator-kits"; export const assetViews = async (l) => Object.fromEntries(l.map((a) => [a.id, { id: a.id, slot: a.slot, url: "https://signed.test/" + a.id }])); export const assetsById = async (u, ids) => Object.fromEntries((globalThis.__assets ?? []).filter((a) => a.user === u && ids.includes(a.id)).map((a) => [a.id, a])); export const mentionedAssets = (k) => JSON.stringify(k ?? null).match(/[0-9a-f-]{36}/g) ?? []'), ctx)
    if (spec.startsWith('@/') || (spec.startsWith('./') && ctx.parentURL?.includes('/lib/creator/') && !spec.endsWith('.ts'))) {
      const url = spec.startsWith('@/') ? new URL(`${spec.slice(2)}.ts`, ROOT) : new URL(`${spec}.ts`, ctx.parentURL)
      return next(url.href, ctx)
    }
    return next(spec, ctx)
  },
})

const { __db, supabaseAdmin } = await import('./fakes/supabase-admin.mjs')
const MK = await import('../lib/creator/market.ts')
const L = await import('../lib/creator/library.ts')
const D = await import('../lib/creator/designs.ts')
const { normalizeDesign } = await import('../lib/creator/model.ts')
const { DEFAULT_KIT } = await import('../lib/creator/kit.ts')

const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const uuid = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`
const rows = (t) => __db.tables[t] ?? []
const balance = (u) => globalThis.__led.filter((r) => r.u === u).reduce((a, r) => a + r.n, 0)
const later = (days) => { for (const s of rows('creator_design_sales')) if (s.payout_at) s.payout_at = new Date(Date.parse(s.payout_at) - days * 86_400_000).toISOString() }

// What the migration does in the database itself: unique rows and the two counters.
const from = supabaseAdmin.from
const UNIQUE = {
  creator_design_sales: (r) => (r.kind === 'get' ? `get|${r.listing_id}|${r.buyer_id}` : `use|${r.job_id}`),
  creator_design_reports: (r) => (r.status === 'closed' ? null : `${r.listing_id}|${r.user_id}`),
}
supabaseAdmin.from = (t) => {
  const q = from(t)
  const insert = q.insert.bind(q)
  q.insert = (r) => {
    const key = UNIQUE[t]?.(r)
    if (key && rows(t).some((x) => UNIQUE[t](x) === key)) return Promise.resolve({ data: null, error: { code: '23505' } })
    const seed = t === 'creator_listings' ? { gets: 0, uses: 0, rating_sum: 0, rating_count: 0, snapshot: null, note: null, approved_at: null, updated_at: new Date().toISOString() } : t === 'creator_design_reports' ? { status: 'open' } : {}
    return insert({ id: crypto.randomUUID(), ...seed, ...r })
  }
  return q
}
supabaseAdmin.rpc = async (name, a) => {
  const l = rows('creator_listings').find((x) => x.id === a.p_id)
  if (name === 'creator_listing_bump') { l.gets += a.p_gets; l.uses += a.p_uses }
  if (name === 'creator_listing_rate') {
    const t = (__db.tables.creator_design_ratings ??= [])
    const mine = t.find((x) => x.listing_id === a.p_id && x.user_id === a.p_user)
    if (mine) mine.stars = a.p_stars
    else t.push({ listing_id: a.p_id, user_id: a.p_user, stars: a.p_stars })
    const all = t.filter((x) => x.listing_id === a.p_id)
    l.rating_sum = all.reduce((s, x) => s + x.stars, 0); l.rating_count = all.length
  }
  return { data: null, error: null }
}

const LOGO = uuid(7)
const RABBIT = uuid(8)
const kit = { ...DEFAULT_KIT, logo: { ...DEFAULT_KIT.logo, still: LOGO }, character: { ...DEFAULT_KIT.character, asset: RABBIT } }

function design(n, more = {}) {
  const d = normalizeDesign({ name: `Hlína ${n}`, style: 'Teplé ranní světlo a papír', kit: {} }, 'author').design
  const row = { id: uuid(n), user_id: 'author', ...D.designToRow(d), kit, visibility: 'private', share_token: null, uses: 0, version: 1, copied_from: null, deleted_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...more }
  ;(__db.tables.creator_designs ??= []).push(row)
  return row
}
/** A design of the author's in the library, approved. */
async function listed(n, type, credits) {
  const row = design(n)
  const price = MK.normalizePrice({ type, credits })
  assert.deepEqual(await L.offer({ userId: 'author', design: row, snapshot: await D.freezeRow(row, true), author: 'Studio Hlína', ...price }), { ok: true })
  const l = rows('creator_listings').find((x) => x.design_id === row.id)
  assert.deepEqual(await L.decide(l.id, 'approve', ''), { ok: true })
  return l.id
}

beforeEach(() => {
  __db.reset()
  globalThis.__led = [{ u: 'buyer', n: 100, reason: 'purchase', ref: 'p' }, { u: 'fresh', n: 12, reason: 'welcome_grant', ref: 'w' }]
  globalThis.__bought = new Set(['buyer', 'other'])
  globalThis.__assets = [{ id: LOGO, user: 'author', slot: 'logo', name: 'logo', path: 'author/logo.png', preview: null, w: 10, h: 10 }, { id: RABBIT, user: 'author', slot: 'character', name: 'králík', path: 'author/r.png', preview: null, w: 10, h: 10 }]
})

test('prices: whole credits in the limits; the author’s 80 % and our 20 % always add up', () => {
  assert.deepEqual(MK.normalizePrice({ type: 'free', credits: 90 }), { type: 'free', credits: 0 })
  assert.deepEqual(MK.normalizePrice({ type: 'one_time', credits: 1 }), { type: 'one_time', credits: 5 })
  assert.deepEqual(MK.normalizePrice({ type: 'per_use', credits: 1e9 }), { type: 'per_use', credits: 200 })
  assert.deepEqual(MK.normalizePrice({ type: 'gift', credits: 5 }), { type: 'free', credits: 0 })
  assert.deepEqual(MK.split(40), { author: 32, fee: 8 })
  for (let n = 1; n <= 300; n++) {
    const s = MK.split(n)
    assert.equal(s.author + s.fee, n)
    assert.ok(s.author <= n * 0.8 && s.author > n * 0.8 - 1)
  }
})

test('a private design: nobody else can make anything with it, not even through the library', async () => {
  const d = design(1)
  assert.equal(await D.designForJob('stranger', { id: d.id }), null)
  assert.equal(await D.designForJob('stranger', { shareToken: 'a'.repeat(24) }), null)
  assert.equal(await D.designForJob('stranger', { id: `lib:${d.id}` }), null)
  const own = await D.designForJob('author', { id: d.id })
  assert.equal(own.snapshot.kit.logo.still, LOGO, 'the owner has their logo')
  d.visibility = 'link'; d.share_token = 'b'.repeat(24)
  const shared = await D.designForJob('stranger', { shareToken: d.share_token })
  assert.equal(shared.snapshot.kit.logo.still, null, 'the look travels, the logo does not')
  assert.ok(!shared.snapshot.kitAssets[LOGO] && shared.snapshot.kitAssets[RABBIT])
  assert.equal(await D.designForJob('stranger', { id: d.id }), null, 'the link, not the id')
})

test('offering: waits for approval, and a later change shows only after it is approved too', async () => {
  const d = design(1)
  await L.offer({ userId: 'author', design: d, snapshot: await D.freezeRow(d, true), author: 'Studio Hlína', type: 'free', credits: 0 })
  const l = rows('creator_listings')[0]
  assert.equal(l.status, 'pending')
  assert.equal((await L.getDesign('buyer', l.id)).status, 404, 'nobody gets what was not approved')
  assert.equal(await L.detail('buyer', l.id), null)
  assert.equal((await L.adminList()).items[0].waiting.name, 'Hlína 1')
  await L.decide(l.id, 'approve', '')
  assert.equal(l.status, 'approved')
  assert.equal((await L.detail('buyer', l.id)).author, 'Studio Hlína')
  await L.offer({ userId: 'author', design: d, snapshot: { ...(await D.freezeRow(d, true)), name: 'Nové jméno' }, author: 'Studio Hlína', type: 'one_time', credits: 50 })
  assert.equal((await L.detail('buyer', l.id)).name, 'Hlína 1', 'people still see the approved one')
  await L.decide(l.id, 'reject', 'Cizí logo')
  assert.equal(l.status, 'approved')
  assert.equal(l.price_credits, 0)
  assert.equal((await L.ownListing('author', d.id)).note, 'Cizí logo', 'the author reads why')
  const copy = design(2, { user_id: 'buyer', copied_from: d.id })
  assert.equal((await L.offer({ userId: 'buyer', design: copy, snapshot: await D.freezeRow(copy, true), author: 'Buyer', type: 'one_time', credits: 5 })).code, 'copy', 'a copy cannot be sold on')
})

test('one-time price: paid once, the author gets 80 % after 14 days and only once', async () => {
  const id = await listed(1, 'one_time', 40)
  assert.equal(await D.designForJob('buyer', { id: `lib:${id}` }), null, 'not before it is paid')
  assert.equal((await L.getDesign('fresh', id)).code, 'purchase_needed', 'free starting credits never pay an author')
  assert.equal((await L.getDesign('author', id)).code, 'own')
  assert.deepEqual(await L.getDesign('buyer', id), { ok: true })
  assert.deepEqual(await L.getDesign('buyer', id), { ok: true }, 'a second click costs nothing')
  assert.equal(balance('buyer'), 60)
  const used = await D.designForJob('buyer', { id: `lib:${id}` })
  assert.deepEqual(used.listing, { id, fee: 0 })
  assert.equal(await L.payAuthors(), 0)
  assert.equal(balance('author'), 0, 'nothing before the waiting time is over')
  later(MK.PAYOUT_DAYS + 1)
  assert.equal(await L.payAuthors(), 1)
  assert.equal(await L.payAuthors(), 0)
  assert.equal(balance('author'), 32)
  assert.equal(rows('creator_design_sales')[0].fee_credits, 8)
})

test('too few credits: no design, no sale, nothing for the author', async () => {
  const id = await listed(1, 'one_time', 500)
  const r = await L.getDesign('buyer', id)
  assert.deepEqual([r.status, r.code, r.needed], [402, 'insufficient_credits', 500])
  assert.equal(rows('creator_design_sales').length, 0)
  assert.equal(await D.designForJob('buyer', { id: `lib:${id}` }), null)
})

test('price per use: added for free, the fee goes into the piece’s price and to the author once per piece', async () => {
  const id = await listed(1, 'per_use', 10)
  await L.getDesign('buyer', id)
  assert.equal(balance('buyer'), 100)
  assert.deepEqual((await D.designForJob('buyer', { id: `lib:${id}` })).listing, { id, fee: 10 })
  assert.equal((await D.designForJob('author', { id: `lib:${id}` })).listing.fee, 0, 'an author does not pay themselves')
  const job = { id: uuid(5), user_id: 'buyer', listing_id: id, design_fee: 10 }
  await L.bookUse(job)
  await L.bookUse(job)
  assert.equal(rows('creator_design_sales').filter((s) => s.kind === 'use').length, 1)
  assert.equal(rows('creator_listings')[0].uses, 1)
  later(MK.PAYOUT_DAYS + 1)
  await L.payAuthors()
  assert.equal(balance('author'), 8)
  const run = read('lib/creator/run.ts')
  assert.match(run, /p\.step === 'create' \? listing\?\.fee \?\? 0 : 0/, 'a new version of the piece is not a new use')
  assert.match(read('lib/creator/deliver.ts'), /bookUse\(/, 'booked only when the piece is finished')
})

test('ratings: only from people who made something with it; reports reach the operator', async () => {
  const id = await listed(1, 'free')
  assert.equal((await L.rate('buyer', id, 5)).code, 'not_used')
  await L.getDesign('buyer', id)
  assert.equal((await L.rate('buyer', id, 5)).code, 'not_used', 'having it is not enough')
  __db.tables.creator_jobs = ['buyer', 'author'].map((u, i) => ({ id: uuid(i + 5), user_id: u, listing_id: id, status: 'completed' }))
  assert.deepEqual(await L.rate('buyer', id, 5), { ok: true })
  assert.deepEqual(await L.rate('buyer', id, 3), { ok: true })
  assert.equal((await L.rate('author', id, 5)).code, 'not_used', 'nobody rates their own')
  assert.equal((await L.rate('buyer', id, 9)).code, 'invalid')
  const v = await L.detail('buyer', id)
  assert.deepEqual([v.rating, v.ratings, v.myStars], [3, 1, 3], 'a changed mind is one rating')
  assert.equal(MK.ratingOf(0, 0), null, 'no stars are shown before there are any')
  assert.deepEqual(await L.report('other', id, 'copyright', 'To je moje logo'), { ok: true })
  assert.deepEqual(await L.report('other', id, 'copyright', 'znovu'), { ok: true })
  assert.equal((await L.adminList()).items[0].reports.length, 1)
  await L.decide(id, 'dismiss', '')
  assert.equal((await L.adminList()).items[0].reports.length, 0)
})

test('taken down: nobody can use it, money still on its way goes back to the buyers', async () => {
  const id = await listed(1, 'one_time', 40)
  await L.getDesign('buyer', id)
  await L.decide(id, 'remove', 'Cizí postava')
  assert.equal(balance('buyer'), 100)
  assert.equal(await D.designForJob('buyer', { id: `lib:${id}` }), null)
  assert.equal(await L.detail('buyer', id), null)
  later(MK.PAYOUT_DAYS + 1)
  await L.payAuthors()
  assert.equal(balance('author'), 0)
  const again = await L.offer({ userId: 'author', design: rows('creator_designs')[0], snapshot: await D.freezeRow(rows('creator_designs')[0], true), author: 'Studio Hlína', type: 'free', credits: 0 })
  assert.equal(again.code, 'removed')
})

test('withdrawn by its author: gone from the library, kept by those who have it', async () => {
  const id = await listed(1, 'free')
  await L.getDesign('buyer', id)
  assert.deepEqual(await L.withdraw('author', uuid(1)), { ok: true })
  assert.equal((await L.withdraw('buyer', uuid(1))).code, 'not_found')
  assert.equal((await L.getDesign('other', id)).status, 404)
  assert.ok(await D.designForJob('buyer', { id: `lib:${id}` }))
})

test('doors: the operator’s routes are for admins, the author’s for the owner; the page says how it is paid', () => {
  assert.match(read('app/api/admin/creator-designs/route.ts'), /requireAdmin/)
  assert.match(read('app/api/creator/designs/[id]/listing/route.ts'), /loadOwnRow\(/)
  assert.match(read('app/(app)/admin/page.tsx'), /<CreatorDesignsAdmin \/>/)
  const sql = read('supabase/migration-creator-designs.sql')
  for (const t of ['creator_assets', 'creator_listings', 'creator_design_sales', 'creator_design_ratings', 'creator_design_reports']) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t)
  assert.match(sql, /'creator-kits', 'creator-kits', false/, 'a private bucket')
  assert.match(sql, /uq_creator_sales_get[\s\S]*uq_creator_sales_use/)
})
