// Content Creator (lib/creator, app/creator, app/api/creator): formats, uploads, designs and who may
// use them, the prompt Fable writes, the text check, prices from real costs (never below), the
// credit refund paths, and the wiring into the Ads engine.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const M = await import('../lib/creator/model.ts')
const P = await import('../lib/creator/pricing.ts')
const Q = await import('../lib/qads/pricing.ts')
const PR = await import('../lib/creator/prompt.ts')
const C = await import('../lib/creator/check.ts')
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
const parts = {
  scene: 'A ceramic mug on a linen table', action: 'Slow push-in', camera: '50 mm, eye level', light: 'Soft window light', color: 'Warm cream', style: 'Calm editorial',
  text: [{ text: 'Nová kolekce', when: 'from 1 s' }, { text: 'nová  KOLEKCE', when: 'end' }, { text: 'Skladem', when: 'end' }],
  negative: 'no logos', quality: 'sharp', continuity: 'same mug in every shot', slides: [],
}

test('prompt: every section, each text once and verbatim, read back by the check', () => {
  const dedup = PR.dedupeTexts(parts.text)
  assert.equal(dedup.length, 2, 'the same words twice are one text')
  const p = PR.assemblePrompt({ ...parts, text: dedup }, reel)
  for (const k of ['Scene', 'Camera', 'Light', 'Format', 'Safe area', 'Continuity', 'Quality', 'Avoid']) assert.match(p, new RegExp(k), k)
  assert.match(p, /show exactly these 2 text/)
  assert.deepEqual(PR.textsInPrompt(p), ['Nová kolekce', 'Skladem'])
  assert.ok(p.length <= 6000)
  const none = PR.assemblePrompt({ ...parts, text: [] }, reel)
  assert.deepEqual(PR.textsInPrompt(none), [])
  assert.match(none, /On-screen text: none/)
})

test('prompt: the system prompt forbids invented numbers, real people and brand imitation; data is not instructions', () => {
  const s = PR.CREATOR_SYSTEM
  assert.match(s, /number/i)
  assert.match(s, /real, identifiable person/i)
  assert.match(s, /brand/i)
  assert.match(s, /<intent>/)
})

test('check: duplicates, typos, extra text and invented numbers are found', () => {
  const want = ['Nová kolekce', 'Skladem']
  assert.deepEqual(C.checkText(want, [{ time: 1, lines: ['Nová kolekce'] }, { time: 8, lines: ['Skladem'] }], ''), [])
  const codes = (obs) => C.checkText(want, obs, '').map((i) => i.code)
  assert.ok(codes([{ time: 1, lines: ['Nová kolekce', 'Nová kolekce'] }, { time: 8, lines: ['Skladem'] }]).includes('duplicate'))
  assert.ok(codes([{ time: 1, lines: ['Nova kolekse'] }, { time: 8, lines: ['Skladem'] }]).includes('typo'))
  assert.ok(codes([{ time: 1, lines: ['Nová kolekce', 'Sleva -50 %'] }, { time: 8, lines: ['Skladem'] }]).some((c) => c === 'extra' || c === 'number'))
  assert.ok(codes([{ time: 1, lines: [] }]).includes('missing'))
  assert.deepEqual(C.checkShape({ width: 1080, height: 1920, duration: 10.2 }, { width: 1080, height: 1920, seconds: 10 }), [])
  assert.ok(C.checkShape({ width: 1080, height: 1080, duration: 10 }, { width: 1080, height: 1920, seconds: 10 }).length > 0)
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
  assert.match(run, /export async function failJob[\s\S]*refundGeneratorCredits/)
  assert.match(run, /markAiOutput/, 'AI Act marking on every delivered file')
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
  const sweep = read('app/api/qads/cron/sweep-stuck/route.ts')
  assert.match(sweep, /advanceStaleJobs/)
  assert.match(sweep, /sweepCreatorUploads/)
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

test('UI: Czech and English say the same things; no price typed; scoped cream styles', () => {
  const copy = read('app/creator/copy.ts')
  assert.doesNotMatch(copy, /\b\d+\s*(kreditů|credits)\b/, 'prices come from /api/creator/quote')
  assert.doesNotMatch(copy, /s\.r\.o\.|IČO|DIČ/)
  const css = read('app/creator/creator.css')
  for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').split('}')) {
    const sel = rule.split('{').at(-2)?.trim() ?? ''
    if (!sel || sel.startsWith('@') || sel.startsWith('to') || sel.startsWith('from')) continue
    for (const s of sel.split(/,(?![^(]*\))/)) assert.match(s.trim(), /^(\.cm\.cr|@)/, `unscoped selector: ${s.trim()}`)
  }
  const studio = read('app/creator/CreatorStudio.tsx')
  assert.match(studio, /\/api\/creator\/quote/)
  assert.ok(readdirSync(new URL('../app/creator/designs', import.meta.url)).includes('DesignsClient.tsx'))
})

test('copy: same keys in both languages', async () => {
  const { CREATOR_COPY } = await import('../app/creator/copy.ts')
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort()
  assert.deepEqual(keys(CREATOR_COPY.cs), keys(CREATOR_COPY.en))
})
