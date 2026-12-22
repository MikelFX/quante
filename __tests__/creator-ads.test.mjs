// Content Creator ↔ Ads (lib/creator/ad.ts, ads.ts, dress.ts): a finished piece as an ad, what its
// links brought back, another one like it, and the Brand kit over an ad made in Ads. The database and
// the storage are in memory; the numbers are only ever what the store and the reports counted.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
const js = (s) => `data:text/javascript,${encodeURIComponent(s)}`
const SWAP = {
  'server-only': js(''),
  '@/lib/supabase/admin': new URL('fakes/supabase-admin.mjs', import.meta.url).href,
  '@/lib/qads/provenance/mark': js('export const markAiOutput = async (b, mime, source) => { globalThis.__marked.push([mime, source]); return b }'),
}
const HERE = {
  './composite': js('export const composite = async (o) => { globalThis.__composed.push(o); return globalThis.__compose(o) }'),
  './designs': js('export const designForJob = async (u, ref) => globalThis.__designs[ref.id] ?? null'),
  './media': js(`import { mkdtempSync } from 'node:fs'
    export const withTemp = async (fn) => fn(mkdtempSync('/tmp/creator-ads-'), 'ffmpeg')
    export const download = async (bucket, path) => { globalThis.__read.push(bucket + '/' + path); return '/tmp/in' }
    export const probe = async () => globalThis.__probe`),
}
registerHooks({
  resolve(spec, ctx, next) {
    if (SWAP[spec]) return next(SWAP[spec], ctx)
    if (HERE[spec] && ctx.parentURL?.endsWith('/lib/creator/dress.ts')) return next(HERE[spec], ctx)
    if (spec.startsWith('@/') || (spec.startsWith('.') && ctx.parentURL?.includes('/lib/') && !/\.\w+$/.test(spec))) {
      const base = spec.startsWith('@/') ? new URL(spec.slice(2), ROOT) : new URL(spec, ctx.parentURL)
      const file = ['.ts', '.tsx', '/index.ts'].map((e) => new URL(base.href + e)).find((u) => existsSync(u))
      if (file) return next(file.href, ctx)
    }
    return next(spec, ctx)
  },
})

const { __db } = await import('./fakes/supabase-admin.mjs')
const A = await import('../lib/creator/ad.ts')
const S = await import('../lib/creator/ads.ts')
const D = await import('../lib/creator/dress.ts')
const PR = await import('../lib/creator/prompt.ts')
const Q = await import('../lib/qads/pricing.ts')
const { adRef } = await import('../lib/qads/ad-link.ts')
const { DEFAULT_KIT } = await import('../lib/creator/kit.ts')
const { PRESET_DESIGNS } = await import('../lib/creator/model.ts')

const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const uuid = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`
const rows = (t) => __db.tables[t] ?? []
const files = () => Object.keys(__db.objects).sort()
const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString()

function piece(over = {}) {
  const id = over.id ?? uuid(1)
  const out = over.output ?? { slides: [`u1/creator/${id}/piece.mp4`], cover_path: `u1/creator/${id}/cover.jpg`, mime: 'video/mp4', quality: 'draft' }
  for (const p of [...out.slides, out.cover_path].filter(Boolean)) __db.objects[`qads-outputs/${p}`] = Buffer.from(p)
  const job = {
    id, user_id: 'u1', root_id: id, parent_id: null, version_no: 1, step: 'create', design_id: uuid(7), design_snapshot: { name: 'Můj styl', kit: DEFAULT_KIT, kitAssets: {} }, listing_id: null,
    format: 'reel', kind: 'video', seconds: 10, slides: 1, language: 'cs', status: 'completed', completed_at: ago(1), created_at: ago(1), files_deleted_at: null,
    caption: 'Hrnek, který drží teplo. Vyberte si barvu.', hashtags: ['#hrnek'], prompt_parts: { text: [{ role: 'headline', text: 'Teplo na dlouho', start: 0, end: 4, slide: 1 }, { role: 'cta', text: 'Kupte si ho', start: 7, end: 10, slide: 1 }] }, inputs: [], ...over, output: out,
  }
  ;(__db.tables.creator_jobs ??= []).push(job)
  return job
}
const choice = (over = {}) => ({ projectId: uuid(9), productName: 'Hrnek Mlha', productDescription: '', concept: null, ...over })
const order = (gen, item, over = {}) => ({ id: crypto.randomUUID(), project_id: uuid(9), status: 'pending', payment_status: 'paid', payment_method: 'card', total_cents: 49_000, currency: 'CZK', attribution: { utm_id: adRef(gen, item) }, created_at: ago(0), ...over })

beforeEach(() => {
  __db.reset()
  globalThis.__marked = []; globalThis.__composed = []; globalThis.__read = []; globalThis.__designs = {}
  globalThis.__probe = { width: 720, height: 1280, duration: 5 }
  globalThis.__compose = async (o) => { const file = join(o.dir, 'out'); writeFileSync(file, 'dressed'); return { file } }
  __db.tables.projects = [{ id: uuid(9), user_id: 'u1', updated_at: ago(1) }]
})

// ─── A piece as an ad ─────────────────────────────────────────────────────────────

test('a finished piece becomes an ordinary ad with its own copies of the files, free, once', async () => {
  const job = piece()
  assert.equal(await S.sendToAds(job, choice()), 'ok')
  const [gen] = rows('qads_generations')
  assert.equal(gen.id, S.adGenerationId(job.id))
  assert.match(gen.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.deepEqual([gen.style, gen.status, gen.total_credits_reserved, gen.project_id, gen.product_name, gen.video_duration_s], [Q.CREATOR_AD_STYLE, 'completed', 0, uuid(9), 'Hrnek Mlha', 10])
  const [item] = rows('qads_items')
  assert.deepEqual([item.higgsfield_model, item.prompt_used, item.credits_charged, item.format, item.kind], [Q.QADS_CREATOR_MODEL, A.pieceMark(job.id), 0, '9:16', 'video'])
  assert.equal(A.jobOfMark(item.prompt_used), job.id)
  assert.ok(__db.objects[`qads-outputs/${item.storage_path}`].equals(Buffer.from(job.output.slides[0])), 'the same bytes, so the AI mark stays inside')
  const [copy] = rows('qads_ad_copy')
  assert.deepEqual([copy.user_id, copy.hook, copy.headline, copy.cta, copy.primary_text], ['u1', 'Teplo na dlouho', 'Teplo na dlouho', 'Kupte si ho', 'Hrnek, který drží teplo. Vyberte si barvu.\n\n#hrnek'])

  // again: only the shop and the product change
  const before = files()
  assert.equal(await S.sendToAds(job, choice({ projectId: null, productName: 'Hrnek Déšť' })), 'ok')
  assert.deepEqual([rows('qads_generations').length, rows('qads_items').length, rows('qads_generations')[0].product_name], [1, 1, 'Hrnek Déšť'])
  assert.deepEqual(files(), before)
})

test('the piece outlives its 24 hours as an ad; a piece whose files are gone cannot be sent', async () => {
  const job = piece()
  await S.sendToAds(job, choice())
  for (const p of [...job.output.slides, job.output.cover_path]) delete __db.objects[`qads-outputs/${p}`]
  const { ad } = await S.pieceAd('u1', job)
  assert.equal(ad.media.length, 1)
  assert.ok(ad.cover)
  assert.equal(await S.sendToAds(piece({ id: uuid(2), completed_at: ago(25) }), choice()), 'gone')
  assert.equal(await S.sendToAds(piece({ id: uuid(3), status: 'failed' }), choice()), 'gone')
})

test('a carousel is one ad with a version per slide; a copy that fails leaves nothing behind', async () => {
  const slides = [1, 2, 3].map((n) => `u1/creator/c/${n}.jpg`)
  const job = piece({ format: 'carousel', kind: 'image', seconds: 0, slides: 3, output: { slides, cover_path: null, mime: 'image/jpeg', quality: 'final' }, prompt_parts: { text: [1, 2, 3].map((n) => ({ role: 'headline', text: `Snímek ${n}`, start: 0, end: 0, slide: n })) } })
  assert.equal(await S.sendToAds(job, choice()), 'ok')
  assert.deepEqual(rows('qads_items').map((i) => i.variant_idx), [0, 1, 2])
  assert.deepEqual(rows('qads_ad_copy').map((c) => c.headline), ['Snímek 1', 'Snímek 2', 'Snímek 3'])

  const broken = piece({ id: uuid(2), format: 'carousel', kind: 'image', output: { slides: ['u1/creator/d/1.jpg', 'u1/creator/d/2.jpg'], cover_path: null, mime: 'image/jpeg', quality: 'final' } })
  delete __db.objects['qads-outputs/u1/creator/d/2.jpg']
  const before = files()
  assert.equal(await S.sendToAds(broken, choice()), 'failed')
  assert.deepEqual(files(), before)
  assert.equal(rows('qads_generations').length, 1)
})

test('new words on a piece reach its ad; the link stays, the old file goes', async () => {
  const job = piece()
  await S.sendToAds(job, choice())
  const was = { ...rows('qads_items')[0] }
  __db.objects['qads-outputs/u1/creator/new.mp4'] = Buffer.from('new words')
  await S.refreshAd({ ...job, output: { ...job.output, slides: ['u1/creator/new.mp4'] }, prompt_parts: { text: [{ role: 'headline', text: 'Nová slova', start: 0, end: 4, slide: 1 }] } })
  const now = rows('qads_items')[0]
  assert.equal(now.id, was.id)
  assert.notEqual(now.storage_path, was.storage_path)
  assert.equal(__db.objects[`qads-outputs/${now.storage_path}`].toString(), 'new words')
  assert.ok(!__db.objects[`qads-outputs/${was.storage_path}`])
  assert.equal(rows('qads_ad_copy')[0].headline, 'Nová slova')
  // not an ad: nothing happens
  await S.refreshAd(piece({ id: uuid(2) }))
  assert.equal(rows('qads_items').length, 1)
})

test('removing the ad deletes its files and rows, the piece and the orders stay; nobody else can', async () => {
  const job = piece()
  await S.sendToAds(job, choice())
  const gen = S.adGenerationId(job.id)
  __db.tables.store_orders = [order(gen, rows('qads_items')[0].id)]
  assert.equal(await S.removeFromAds('u2', job.id), true)
  assert.equal(rows('qads_generations').length, 1)
  assert.equal(await S.removeFromAds('u1', job.id), true)
  assert.equal(rows('qads_generations').length, 0)
  assert.deepEqual(files(), [...job.output.slides, job.output.cover_path].map((p) => `qads-outputs/${p}`).sort())
  assert.equal(rows('store_orders').length, 1)
  assert.deepEqual(await S.pieceAd('u1', job), { ad: null, numbers: A.NO_NUMBERS, ready: true })
})

// ─── What came back ───────────────────────────────────────────────────────────────

test('numbers are the store’s visits and real orders; a network’s clicks only when the store counted none', async () => {
  const job = piece()
  await S.sendToAds(job, choice())
  const gen = S.adGenerationId(job.id)
  const item = rows('qads_items')[0].id
  __db.tables.qads_ad_clicks = [{ project_id: uuid(9), ref: adRef(gen, item), clicks: 40 }, { project_id: uuid(8), ref: adRef(gen, item), clicks: 999 }]
  __db.tables.qads_ad_stats = [{ user_id: 'u1', ref: adRef(gen, item), clicks: 70 }]
  __db.tables.store_orders = [order(gen, item), order(gen, item, { total_cents: 51_000 }), order(gen, item, { payment_status: 'test_paid' }), order(gen, item, { payment_status: 'pending' }), order(gen, item, { project_id: uuid(8) })]
  const { numbers, ready } = await S.pieceAd('u1', job)
  assert.equal(ready, true)
  assert.deepEqual([numbers.visits, numbers.orders, numbers.revenue], [40, 2, [{ currency: 'CZK', cents: 100_000 }]])
  __db.tables.qads_ad_clicks = []
  assert.equal((await S.pieceAd('u1', job)).numbers.visits, 70)
  // without the results migration: nothing measured, not a failure
  for (const t of ['qads_ad_clicks', 'qads_ad_stats']) __db.missing.add(t)
  assert.equal((await S.pieceAd('u1', job)).numbers.visits, 0)
  __db.missingColumns.store_orders = ['attribution']
  assert.equal((await S.pieceAd('u1', job)).ready, false)
})

test('results: per piece over its versions, per Brand kit incl. ours and ads dressed in one', async () => {
  const v1 = piece()
  const v2 = piece({ id: uuid(2), root_id: v1.id })
  const ours = piece({ id: uuid(3), design_id: null, design_snapshot: { name: PRESET_DESIGNS[0].name } })
  for (const j of [v1, v2, ours]) await S.sendToAds(j, choice())
  const itemOf = (j) => rows('qads_items').find((i) => i.prompt_used === A.pieceMark(j.id)).id
  rows('qads_generations').push({ id: uuid(5), user_id: 'u1', style: 'studio' })
  rows('qads_items').push({ id: uuid(6), generation_id: uuid(5), user_id: 'u1', higgsfield_model: Q.QADS_CREATOR_MODEL, prompt_used: A.dressMark(uuid(7), 'Můj styl', uuid(4)), status: 'completed' })
  const click = (gen, item, clicks) => ({ project_id: uuid(9), ref: adRef(gen, item), clicks })
  __db.tables.qads_ad_clicks = [click(S.adGenerationId(v1.id), itemOf(v1), 20), click(S.adGenerationId(v2.id), itemOf(v2), 5), click(S.adGenerationId(ours.id), itemOf(ours), 3), click(uuid(5), uuid(6), 11), click(uuid(5), uuid(4), 500)]
  const r = await S.creatorResults('u1')
  assert.equal(r.pieces.find((p) => p.rootId === v1.id).numbers.visits, 25)
  const kit = r.kits.find((k) => k.key === uuid(7))
  assert.deepEqual([kit.ads, kit.numbers.visits, kit.verdict], [3, 36, 'ok'], 'the undressed version of the same ad does not count')
  assert.deepEqual([r.kits.find((k) => k.key === PRESET_DESIGNS[0].id).numbers.visits, r.kits.length], [3, 2])
  assert.deepEqual(await S.creatorResults('u2'), { ready: true, pieces: [], kits: [] })
})

test('a Brand kit is best only against another one with enough visits and with orders of its own', () => {
  const n = (visits, orders) => ({ visits, orders, paid: orders, revenue: [] })
  const v = (list) => Object.fromEntries(A.kitResults(list.map(([kit, visits, orders]) => ({ kit, numbers: n(visits, orders) }))).map((k) => [k.key, k.verdict]))
  assert.deepEqual(v([['a', 29, 20]]), { a: 'few' })
  assert.deepEqual(v([['a', 400, 20]]), { a: 'ok' }, 'nobody to beat')
  assert.deepEqual(v([['a', 400, 20], ['b', 20, 9]]), { a: 'ok', b: 'few' })
  assert.deepEqual(v([['a', 40, 2], ['b', 400, 1]]), { a: 'ok', b: 'ok' }, 'two orders are luck')
  assert.deepEqual(v([['a', 400, 20], ['b', 400, 5]]), { a: 'best', b: 'ok' })
  assert.deepEqual(v([['a', 100, 5], ['b', 100, 5]]), { a: 'ok', b: 'ok' })
})

// ─── Another one like this ────────────────────────────────────────────────────────

test('another one like this: the earlier piece goes to the model as data, its product does not', () => {
  const base = { intent: 'nový hrnek', settings: { format: 'reel', kind: 'video', seconds: 10, slides: 1 }, designBlock: null, frameTimes: [], inputKind: 'image', language: 'cs', character: false }
  assert.ok(!PR.createUserText(base).includes('earlier_piece'))
  const t = PR.createUserText({ ...base, like: { parts: { scene: 'okno' }, caption: 'Starý popisek' } })
  assert.match(t, /<earlier_piece>\n\{"prompt":\{"scene":"okno"\},"caption":"Starý popisek"\}\n<\/earlier_piece>/)
  assert.match(t, /Never carry over a product, name, price or claim/)
  const route = read('app/api/creator/jobs/route.ts')
  assert.match(route, /typeof b\.like === 'string' \? await ownJob\(userId, b\.like\) : null/)
  assert.match(read('lib/creator/run.ts'), /before\?\.user_id === job\.user_id/)
})

// ─── The Brand kit over an ad ─────────────────────────────────────────────────────

function ad(over = {}, gen = {}) {
  __db.tables.qads_generations = [{ id: uuid(5), user_id: 'u1', style: 'studio', ...gen }]
  __db.tables.qads_items = [{ id: uuid(6), generation_id: uuid(5), user_id: 'u1', kind: 'video', format: '9:16', variant_idx: 1, status: 'completed', higgsfield_model: Q.HIGGSFIELD_MODELS.video.slug, storage_bucket: 'qads-outputs', storage_path: 'u1/a/ad.mp4', ...over }]
  globalThis.__designs = { [uuid(7)]: { id: uuid(7), snapshot: { name: 'Můj styl', kit: DEFAULT_KIT, kitAssets: {} } }, 'lib:x': { id: null, snapshot: { name: 'Cizí', kit: DEFAULT_KIT }, listing: { id: 'x', fee: 4 } } }
}
const dress = (over = {}, user = 'u1') => D.dressAd(user, { generationId: uuid(5), itemId: uuid(6), designId: uuid(7), words: { headline: 'Teplo na dlouho', cta: 'Kupte si ho' }, ...over })

test('the Brand kit goes over a clean ad as a new version, free and marked; the original stays', async () => {
  ad()
  const done = await dress()
  assert.equal(done.ok, true)
  const [was, now] = rows('qads_items')
  assert.equal(was.storage_path, 'u1/a/ad.mp4')
  assert.deepEqual([now.id, now.variant_idx, now.credits_charged, now.status, now.higgsfield_model, now.mime_type], [done.itemId, 1, 0, 'completed', Q.QADS_CREATOR_MODEL, 'video/mp4'])
  assert.equal(A.kitOfMark(now.prompt_used), uuid(7))
  assert.equal(A.jobOfMark(now.prompt_used), null)
  assert.deepEqual(globalThis.__marked, [['video/mp4', 'composite']])
  assert.equal(__db.objects[`qads-outputs/${now.storage_path}`].toString(), 'dressed')
  const [o] = globalThis.__composed
  assert.deepEqual([o.video, o.seconds, o.width, o.fmt.id], [true, 5, 720, 'reel'])
  assert.deepEqual(o.texts.map((t) => t.text), ['Teplo na dlouho', 'Kupte si ho'])
  assert.ok(o.texts.every((t) => t.end <= 5 && t.start < t.end))
})

test('with a voice-over its clean mix is taken, so its captions are not under the kit', async () => {
  ad()
  __db.tables.qads_voiceovers = [{ id: uuid(4), item_id: uuid(6), user_id: 'u1', status: 'completed', storage_bucket: 'qads-outputs', storage_path: 'u1/a/captions.mp4', plain_path: 'u1/a/plain.mp4' }]
  assert.equal((await dress({ voiceoverId: uuid(4) })).ok, true)
  assert.deepEqual(globalThis.__read, ['qads-outputs/u1/a/plain.mp4'])
  assert.equal((await dress({ voiceoverId: uuid(3) })).code, 'not_ready')
})

test('what cannot be dressed is refused and nothing is stored', async () => {
  const cases = [
    [() => ad({}, { user_id: 'u2' }), 'not_found'],
    [() => ad({}, { style: 'character' }), 'not_found'],
    [() => ad({ status: 'processing' }), 'not_ready'],
    [() => ad({ format: '1:1' }), 'format'],
    [() => ad({ higgsfield_model: Q.QADS_EDIT_MODEL }), 'format'],
    [() => ad({ higgsfield_model: Q.QADS_CREATOR_MODEL }), 'format'],
    [() => { ad(); globalThis.__designs = {} }, 'design'],
    [() => { ad(); globalThis.__designs[uuid(7)] = globalThis.__designs['lib:x'] }, 'paid'],
    [() => { ad(); globalThis.__compose = async () => null }, 'failed'],
  ]
  for (const [set, code] of cases) {
    set()
    assert.equal((await dress()).code, code)
    assert.equal(rows('qads_items').length, 1, code)
    assert.deepEqual(files(), [], code)
    globalThis.__compose = async (o) => { const file = join(o.dir, 'out'); writeFileSync(file, 'dressed'); return { file } }
  }
})

test('the ad’s own copy fits the kit’s places; empty words draw nothing', () => {
  const w = A.wordsOfCopy({ hook: 'Dlouhá věta '.repeat(20), headline: 'Hrnek Mlha', cta: 'Koupit' })
  assert.ok(w.headline.length <= 70)
  assert.deepEqual(A.dressTexts({ headline: ' ', cta: 'Koupit' }, 0), [{ role: 'cta', text: 'Koupit', start: 0, end: 0, slide: 1 }])
  assert.deepEqual(A.wordsOfCopy(null), {})
  for (const bad of ['', 'creator:x', '{"kit"', '{"kit":5}', null]) assert.equal(A.kitOfMark(bad), null)
})

// ─── The screens and the wiring ───────────────────────────────────────────────────

test('words: both languages, no made-up claims, no arrows or long dashes', async () => {
  const { ADS_COPY } = await import('../app/creator/copy-ads.ts')
  assert.deepEqual(Object.keys(ADS_COPY.cs).sort(), Object.keys(ADS_COPY.en).sort())
  const said = JSON.stringify(ADS_COPY, (_k, v) => (typeof v === 'function' ? String(v) : v))
  assert.ok(!/[→←—]|Qads|Quante/.test(said))
  const { serverText } = await import('../app/creator/errors.ts')
  for (const p of ['app/api/creator/jobs/[id]/ad/route.ts', 'app/api/creator/jobs/route.ts']) {
    for (const [, words] of read(p).matchAll(/error: '([^']+)'/g)) if (!['Not found.', 'Could not read the results.', 'Invalid request.', 'Upload a video, photo or file first.'].includes(words) && !/rights/.test(words)) assert.notEqual(serverText('cs', words), words, words)
  }
})

test('every new route is the owner’s alone and none of them takes credits', () => {
  for (const p of ['app/api/creator/jobs/[id]/ad/route.ts', 'app/api/creator/jobs/[id]/like/route.ts', 'app/api/creator/results/route.ts', 'app/api/creator/dress/route.ts']) {
    const src = read(p)
    assert.match(src, /await auth\(\)/, p)
    assert.match(src, /status: 401/, p)
    assert.ok(!/debit|reserve/i.test(src), p)
  }
  assert.match(read('next.config.ts'), /'\/api\/creator\/dress': \[.*ffmpeg.*CREATOR_FILES.*C2PA_NATIVE\]/)
})

test('in Ads a Creator piece says so, can be made again, and only clean ads take a Brand kit', () => {
  const r = read('app/qads/QadsResults.tsx')
  assert.match(r, /'creator-ad': 'Content Creator'/)
  assert.match(r, /\/creator\?make=1&like=\$\{pieceId\}/)
  assert.match(r, /brandKit=\{editable && !!kitAdFormat\(item\.format\) && item\.higgsfieldModel !== QADS_CREATOR_MODEL && item\.higgsfieldModel !== QADS_EDIT_MODEL\}/)
  assert.equal(Q.isEditModel(Q.QADS_CREATOR_MODEL), true, 'no Regenerate, no 1080p offer')
  assert.equal(Q.aiVideoEditable(Q.QADS_CREATOR_MODEL), false)
})

test('Creator is in the site’s menu, footer, sitemap, the app and the agents’ pages, and may be found', async () => {
  const { NAV } = await import('../components/cream/words.ts')
  for (const l of ['en', 'cs', 'de', 'ru']) assert.equal(NAV[l].creator, 'Creator')
  assert.match(read('components/cream/Nav.tsx'), /BAR = \['studio', 'ads', 'creator'/)
  assert.match(read('components/cream/Nav.tsx'), /MENU = \['studio', 'ads', 'creator'/)
  assert.match(read('components/cream/Footer.tsx'), /label: 'Content Creator', href: appHref\('\/creator' \+ l\)/)
  assert.match(read('app/(app)/AppShell.tsx'), /href: '\/creator'/)
  assert.match(read('app/sitemap.ts'), /path: '\/creator'/)
  assert.match(read('app/creator/page.tsx'), /robots: Object\.keys\(rest\)\.length \? 'noindex' : 'index'/)
  assert.match(read('app/creator/layout.tsx'), /robots: \{ index: false \}/, 'designs, library and pieces stay out')
})
