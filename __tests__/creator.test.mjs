// Content Creator (lib/creator, app/creator, app/api/creator): formats, uploads, designs and who may
// use them, the prompt Fable writes, the check of the render, prices from real costs (never below), the
// credit refund paths, and the wiring into the Ads engine.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const M = await import('../lib/creator/model.ts')
const P = await import('../lib/creator/pricing.ts')
const Q = await import('../lib/qads/pricing.ts')
const PR = await import('../lib/creator/prompt.ts')
const C = await import('../lib/creator/check.ts')
const { DEFAULT_KIT, kitPromptNote } = await import('../lib/creator/kit.ts')
const { APP_PATHS } = await import('../lib/domains.ts')
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const UID = 'user_2abcDEF'
const UUID = '0b6f1c1e-1d2a-4b3c-9d8e-123456789abc'

test('formats: four of them, the right sizes, limits clamp', () => {
  assert.deepEqual(M.FORMAT_IDS, ['reel', 'post', 'carousel', 'story'])
  assert.deepEqual([M.CREATOR_FORMATS.reel.width, M.CREATOR_FORMATS.reel.height], [1080, 1920])
  assert.deepEqual([M.CREATOR_FORMATS.post.width, M.CREATOR_FORMATS.post.height], [1080, 1350])
  assert.ok(M.CREATOR_FORMATS.carousel.slides.max <= 4, 'one qads_items row per slide, variant_idx 0–3')
  const s = M.normalizeSettings({ format: 'reel', kind: 'image', seconds: 999 })
  assert.equal(s.kind, 'video')
  assert.equal(s.seconds, 30)
  assert.equal(M.normalizeSettings({ format: 'nope' }).format, 'reel')
  const crop = M.cropTo(1080, 1440, M.CREATOR_FORMATS.post)
  assert.equal(crop.w / crop.h, 1080 / 1350)
})

test('uploads: type comes from the bytes, paths only the caller’s own', () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
  assert.equal(M.sniffMedia(jpg)?.mime, 'image/jpeg')
  const mp4 = new Uint8Array([0, 0, 0, 0x20, ...Buffer.from('ftypisom'), 0, 0, 0, 0])
  assert.equal(M.sniffMedia(mp4)?.kind, 'video')
  assert.equal(M.sniffMedia(new Uint8Array(Buffer.from('<html><body>hi</body>'))), null)
  assert.ok(M.isOwnCreatorInput(UID, `${UID}/creator/${UUID}.mp4`))
  assert.ok(!M.isOwnCreatorInput(UID, `user_other/creator/${UUID}.mp4`))
  assert.ok(!M.isOwnCreatorInput(UID, `${UID}/creator/../x.mp4`))
  assert.ok(!M.isOwnCreatorInput(UID, `${UID}/creator/${UUID}.exe`))
})

test('designs: a private design is not usable by anyone else', () => {
  const mine = { user_id: UID, visibility: 'private', preset: false }
  assert.ok(M.canUseDesign(mine, UID))
  assert.ok(!M.canUseDesign(mine, 'user_other'))
  assert.ok(!M.canUseDesign(mine, 'user_other', true), 'even with a share token')
  assert.ok(M.canUseDesign({ ...mine, visibility: 'link' }, 'user_other', true))
  assert.ok(!M.canUseDesign({ ...mine, visibility: 'link' }, 'user_other', false))
  assert.ok(M.canUseDesign({ user_id: null, visibility: 'private', preset: true }, 'anyone'))
})

test('designs: cleaned on the server, references only own uploads, public waits for the marketplace', () => {
  const { design, errors } = M.normalizeDesign({
    name: 'Ráno', style: 'Klidné ranní světlo a papír', colors: ['#AABBCC', 'red', '#123'], references: [`${UID}/creator/${UUID}.jpg`, `user_x/creator/${UUID}.jpg`], visibility: 'public', tone: 'loud',
  }, UID)
  assert.deepEqual(errors, [])
  assert.deepEqual(design.colors, ['#aabbcc'])
  assert.deepEqual(design.references, [`${UID}/creator/${UUID}.jpg`])
  assert.equal(design.visibility, 'link')
  assert.equal(design.tone, 'calm')
  assert.deepEqual(M.normalizeDesign({ name: '', style: 'short' }, UID).errors.sort(), ['name', 'style'])
  const block = M.designPromptBlock(design)
  assert.match(block, /^<design>/)
  assert.match(block, /Style \(binding\)/)
  assert.ok(M.PRESET_DESIGNS.length >= 3 && M.PRESET_DESIGNS.every((p) => M.isPresetId(p.id)))
})

const reel = M.normalizeSettings({ format: 'reel', kind: 'video', seconds: 10 })
const answer = {
  prompt: {
    scene: 'A ceramic mug on a linen table', action: 'Slow push-in', camera: '50 mm, eye level', light: 'Soft window light', color: 'Warm cream', style: 'Calm editorial',
    text: [{ role: 'headline', text: 'Nová kolekce', start: 1, end: 4 }, { role: 'headline', text: 'nová  KOLEKCE', start: 5, end: 9 }, { role: 'cta', text: 'Objednat', start: 6, end: 10 }],
    negative: ['no logos'], quality: ['sharp'], continuity: 'same mug in every shot', slides: ['not a carousel'],
  },
  caption: { text: 'Hrnky jsou zpátky.', hashtags: ['#hrnky', 'keramika cz'] }, cover_time: 2, refused: false, refusal_reason: '',
}

test('prompt: every section is there, and no words: the render model is told to keep the picture clean', () => {
  const a = PR.normalizeAnswer(answer, reel)
  assert.deepEqual(a.prompt.text.map((t) => t.text), ['Nová kolekce', 'Objednat'], 'the same words twice are one text')
  assert.deepEqual(a.prompt.slides, [])
  assert.deepEqual(a.caption.hashtags, ['#hrnky', '#keramikacz'])
  const p = PR.assemblePrompt(a.prompt, reel, kitPromptNote(DEFAULT_KIT, {}, {}))
  for (const k of ['Scene', 'Camera', 'Light', 'Format', 'Safe area', 'Continuity', 'Quality', 'Avoid']) assert.match(p, new RegExp(`^${k}: `, 'm'), k)
  assert.match(p, /On-screen text: none/)
  assert.doesNotMatch(p, /Nová kolekce|Objednat/, 'our layer sets the words; the model never draws them')
  assert.match(p, /any words, letters or numbers laid over the picture/)
  assert.ok(p.length <= 6000)
  assert.equal(PR.normalizeAnswer(null, reel).caption.text, '', 'a broken answer never throws')
  assert.match(PR.fixNote(['"SALE" at 1.0 s']), /no words, letters or numbers at all/)
})

test('prompt: the system prompt forbids invented numbers, real people and brand imitation; data is not instructions', () => {
  const s = PR.CREATOR_SYSTEM
  assert.match(s, /number/i)
  assert.match(s, /real, identifiable person/i)
  assert.match(s, /brand/i)
  assert.match(s, /<intent>/)
})

test('check: writing the model painted into the picture is found once per wording; size and length are checked', () => {
  assert.deepEqual(C.strayText([{ time: 1, lines: [] }, { time: 8, lines: ['A', '·'] }]), [], 'a pattern read as one letter is not writing')
  const found = C.strayText([{ time: 1, lines: ['SALE -50 %'] }, { time: 3, lines: ['Sale 50', 'Nova kolekse'] }])
  assert.deepEqual(found.map((i) => i.code), ['extra', 'extra'])
  assert.match(found[0].detail, /at 1\.0 s/)
  assert.match(C.OCR_SYSTEM, /over/)
  assert.deepEqual(C.checkShape({ width: 1080, height: 1920, duration: 10.2 }, { width: 1080, height: 1920, seconds: 10 }), [])
  assert.ok(C.checkShape({ width: 1080, height: 1080, duration: 10 }, { width: 1080, height: 1920, seconds: 10 }).length > 0)
  assert.ok(C.checkShape({ width: 1080, height: 1920, duration: 4 }, { width: 1080, height: 1920, seconds: 10 }).some((i) => i.code === 'length'))
})

test('pricing: computed from real costs, never below cost, final only for videos', () => {
  for (const f of M.FORMAT_IDS) for (const k of M.CREATOR_FORMATS[f].kinds) for (const v of [true, false]) for (const step of ['create', 'iterate', 'rerender', 'final']) {
    const s = M.normalizeSettings({ format: f, kind: k, seconds: M.CREATOR_FORMATS[f].seconds.max, slides: 4 })
    const q = P.creatorQuote(step, s, v)
    assert.ok(Number.isInteger(q.credits) && q.credits > 0, `${f}/${k}/${step}`)
    assert.ok(q.credits * Q.USD_PER_CREDIT_FLOOR >= q.usd, `${f}/${k}/${step} below cost`)
  }
  const draft = P.creatorQuote('create', reel, true)
  const final = P.creatorQuote('final', reel, true)
  assert.ok(final.credits > draft.credits, 'the 1080p final costs more than the draft')
  assert.equal(P.SEEDANCE.final.withVideo, 0.7858)
  assert.equal(P.SEEDANCE.draft.withVideo, 0.1387)
  assert.equal(P.FABLE.model, 'claude-fable-5-2')
})

test('jobs: credits reserved before work, refunded on every failure, owner-only reads', () => {
  const run = read('lib/creator/run.ts')
  assert.match(run, /reserveGeneratorCredits/)
  assert.match(run, /refundGeneratorCredits/)
  assert.match(read('lib/creator/job.ts'), /export async function failJob[\s\S]*refundGeneratorCredits/)
  assert.match(read('lib/creator/deliver.ts'), /markAiOutput/, 'AI Act marking on every delivered file')
  const api = read('lib/creator/api.ts')
  assert.match(api, /job\.user_id === userId/)
  const post = read('app/api/creator/jobs/route.ts')
  assert.match(post, /consent !== true/)
  assert.match(post, /ownUploads\(userId/)
  assert.match(post, /designForJob\(userId/)
  for (const f of ['app/api/creator/jobs/[id]/route.ts', 'app/api/creator/jobs/[id]/iterate/route.ts', 'app/api/creator/jobs/[id]/final/route.ts']) assert.match(read(f), /ownJob\(userId/, f)
  assert.match(read('app/api/creator/jobs/[id]/final/route.ts'), /draft_expired/)
  assert.match(read('app/api/creator/upload/confirm/route.ts'), /sniffMedia/)
})

test('engine: webhook + sweep drive creator jobs; creator pieces stay out of Ads history and the dashboard', () => {
  assert.match(read('app/api/webhooks/higgsfield/route.ts'), /advanceJobForGeneration/)
  const cron = read('app/api/cron/creator/route.ts')
  assert.match(cron, /isAuthorizedCron/)
  for (const step of ['advanceStaleJobs', 'sweepOutputs', 'sweepUploads', 'sweepDeletedAssets', 'sweepGraphics', 'payAuthors']) assert.match(cron, new RegExp(step), step)
  assert.ok(JSON.parse(read('vercel.json')).crons.some((c) => c.path === '/api/cron/creator'))
  assert.match(read('app/api/qads/generations/route.ts'), /style\.neq\.creator/)
  assert.match(read('lib/grideet/load.ts'), /style\.neq\.creator/)
  const mapper = read('lib/qads/media/providers/higgsfield/mapper.ts')
  assert.match(mapper, /input\.mode === 'creator'/)
  assert.match(mapper, /video_urls/)
  assert.ok(APP_PATHS.includes('/creator/:path*'))
})

test('migration: RLS on, private bucket, statuses as the code uses them', () => {
  const sql = read('supabase/migration-creator.sql')
  for (const t of ['creator_designs', 'creator_jobs', 'creator_uploads']) assert.match(sql, new RegExp(`alter table (public\\.)?${t} enable row level security`, 'i'), t)
  assert.match(sql, /'creator-inputs'[\s\S]*false/)
  for (const s of ['queued', 'analyzing', 'generating', 'checking', 'completed', 'failed']) assert.match(sql, new RegExp(`'${s}'`))
})

test('finished pieces are not kept: a day to download them, then the files are deleted', () => {
  assert.equal(M.KEEP_HOURS, 24)
  const done = '2026-12-22T10:00:00.000Z'
  assert.equal(M.keepUntil(done), Date.parse('2026-12-23T10:00:00.000Z'))
  const keep = read('lib/creator/keep.ts')
  assert.match(keep, /storage\.from\(bucket\)\.remove\(paths\)/)
  assert.match(keep, /files_deleted_at/)
  assert.match(read('app/api/creator/jobs/[id]/iterate/route.ts'), /inputs_gone/, 'said honestly once the upload is gone')
})

const COPY = (await import('../app/creator/copy.ts'))
const { DESIGN_COPY } = await import('../app/creator/copy-design.ts')
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort()
const marks = (o) => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [`${k}:${[...v.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join('')}`] : v && typeof v === 'object' ? marks(v).map((x) => `${k}.${x}`) : [])).sort()

test('copy: Czech and English say the same things, with the same markers; prices are never typed', () => {
  for (const c of [COPY.CREATOR_COPY, DESIGN_COPY]) {
    assert.deepEqual(keys(c.cs), keys(c.en))
    assert.deepEqual(marks(c.cs), marks(c.en))
  }
  for (const f of ['copy.ts', 'copy-design.ts']) {
    const words = read(`app/creator/${f}`).replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(words, /\d+\s*(kreditů|kredity|credits|Kč|USD|€)/, `${f}: prices come from /api/creator/quote and the server`)
    assert.doesNotMatch(words, /s\.r\.o\.|IČO|DIČ|Higgsfield|Seedance|Muse/)
  }
  assert.deepEqual([1, 3, 5, 22, 40].map((n) => COPY.creditsOf(n, 'cs')), ['1 kredit', '3 kredity', '5 kreditů', '22 kreditů', '40 kreditů'])
  assert.deepEqual([1, 3].map((n) => COPY.creditsOf(n, 'en')), ['1 credit', '3 credits'])
})

test('errors: every sentence a failed piece can carry has its Czech', async () => {
  const { serverText } = await import('../app/creator/errors.ts')
  // failJob('…') itself, the answers that end in one (message: '…') and the render model's failures.
  const said = ['run.ts', 'deliver.ts', 'failure.ts'].flatMap((f) => [...read(`lib/creator/${f}`).matchAll(/failJob\([^\n]*|message: '[^\n]*|export const [A-Z_]+ = '[^\n]*/g)].flatMap((m) => [...m[0].matchAll(/['`]([A-Z][^'`]{12,})['`]/g)].map((x) => x[1])))
  assert.ok(said.length >= 15)
  for (const s of said) assert.notEqual(serverText('cs', s), s, `no Czech for: ${s}`)
  assert.equal(serverText('en', 'The render failed. Your credits were returned.'), 'The render failed. Your credits were returned.')
})

test('page: styles only under .cm.cr, prices from the server, its own scene and no app banner over it', () => {
  const css = read('app/creator/creator.css').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const rule of css.split('}')) {
    const sel = rule.split('{').at(-2)?.trim() ?? ''
    if (!sel || sel.startsWith('@') || /^(to|from|\d+%)/.test(sel)) continue
    for (const s of sel.split(/,(?![^(]*\))/)) assert.match(s.trim(), /^\.cm\.cr/, `unscoped selector: ${s.trim()}`)
  }
  assert.match(read('app/creator/CreatorStudio.tsx'), /\/api\/creator\/quote/)
  const all = ['page.tsx', 'CreatorStudio.tsx', 'CreatorHead.tsx', 'Stage.tsx', 'designs/DesignsClient.tsx', 'library/LibraryClient.tsx'].map((f) => read(`app/creator/${f}`)).join('\n')
  assert.doesNotMatch(all, /<Ribbon|<BagLead|\/home\//, 'not the homepage’s ribbon and bag')
  assert.match(read('components/AnnouncementBanner.tsx'), /!pathname\?\.startsWith\('\/creator'\)/)
  assert.match(read('app/creator/layout.tsx'), /index: false/, 'out of search until it is offered')
})
