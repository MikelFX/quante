// Content Creator — the look of a design (lib/creator/kit*.ts, key.ts, graphics.ts, font-*.ts): what a
// kit may point at, where the words go, that the preview and the finished file come from the same
// numbers, how a drawn graphic is cut out, and what it costs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const K = await import('../lib/creator/kit.ts')
const M = await import('../lib/creator/model.ts')
const S = await import('../lib/creator/kit-svg.ts')
const KEY = await import('../lib/creator/key.ts')
const G = await import('../lib/creator/graphics.ts')
const F = await import('../lib/creator/font-metrics.ts')
const { parseFont } = await import('../lib/creator/font-file.ts')
const { sniffKit, isKitUpload } = await import('../lib/creator/kit-files.ts')
const { USD_PER_CREDIT_FLOOR } = await import('../lib/qads/pricing.ts')
const at = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(at(p), 'utf8')

const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`
const asset = (n, slot, more = {}) => ({ id: id(n), slot, name: slot, w: 600, h: 600, loop: 0, ink: '#0d0c0b', font: null, ...more })
const LOGO = asset(1, 'logo', { w: 900, h: 260 })
const MOVING = asset(2, 'logoMotion', { w: 640, h: 640, loop: 2.4 })
const RABBIT = asset(3, 'character', { w: 700, h: 1000 })
const FRAME = asset(4, 'frame', { w: 1080, h: 1920 })
const FONT = asset(5, 'font', { font: F.FONT_LIBRARY[0].m })
const ALL = Object.fromEntries([LOGO, MOVING, RABBIT, FRAME, FONT].map((a) => [a.id, a]))

test('kit: only the owner’s own files, each in the slot it was made for; everything else falls back', () => {
  const k = K.normalizeKit({
    text: { heading: FONT.id, body: id(9), look: 'own', asset: RABBIT.id, color: 'red', size: 'XXL', motion: 'spin' },
    logo: { still: LOGO.id, motion: LOGO.id, show: 'motion', size: 900 }, character: { asset: FRAME.id, size: 1 },
    frame: { kind: 'own', asset: id(9) }, badge: { kind: 'own' }, end: { kind: 'own', asset: null },
  }, ALL)
  assert.equal(k.text.heading, FONT.id)
  assert.equal(k.text.body, K.DEFAULT_KIT.text.body, 'a file that is not the owner’s is not used')
  assert.equal(k.text.asset, null, 'a character is not a title plate')
  assert.equal(k.text.look, K.DEFAULT_KIT.text.look, '"own" without its graphic is the built-in look')
  assert.equal(k.text.color, K.DEFAULT_KIT.text.color)
  assert.equal(k.logo.still, LOGO.id)
  assert.equal(k.logo.motion, null)
  assert.equal(k.logo.show, 'still', 'no moving logo → the still one shows')
  assert.equal(k.logo.size, 45)
  assert.equal(k.character.asset, null)
  assert.equal(k.character.size, 18)
  assert.equal(k.frame.kind, 'none')
  assert.equal(k.end.kind, 'none')
  assert.deepEqual(K.normalizeKit(null, {}), K.normalizeKit({}, {}), 'nothing saved yet = the default look')
  assert.deepEqual(K.kitAssetIds(k).sort(), [LOGO.id, FONT.id].sort())
})

test('kit: somebody else never gets the author’s logo or uploaded font', () => {
  const k = K.normalizeKit({ text: { heading: FONT.id, body: 'caveat' }, logo: { still: LOGO.id, motion: MOVING.id, show: 'motion' }, character: { asset: RABBIT.id } }, ALL)
  const o = K.kitForOthers(k)
  assert.equal(o.logo.still, null)
  assert.equal(o.logo.motion, null)
  assert.equal(o.text.heading, K.DEFAULT_KIT.text.heading)
  assert.equal(o.text.body, 'caveat', 'a library font travels')
  assert.equal(o.character.asset, RABBIT.id, 'the graphics are what the design is')
  assert.deepEqual(K.kitAssetIds(o), [RABBIT.id])
})

test('words: cleaned, once each, one after another, long enough to read, inside the clip', () => {
  assert.equal(K.cleanOverlay('  Nová\n kolekce 🎉 ', 70), 'Nová kolekce')
  assert.ok(K.cleanOverlay('Ruční výroba z českých dílen každý den', 24).length <= 24)
  assert.doesNotMatch(K.cleanOverlay('Ruční výroba z českých dílen každý den', 24), /[\s,]$/)
  const t = K.planTexts([
    { role: 'headline', text: 'Nová kolekce', start: 0, end: 9 }, { role: 'headline', text: 'nová KOLEKCE', start: 2, end: 9 }, { role: 'headline', text: 'Skladem', start: 1, end: 99 },
    { role: 'badge', text: 'Novinka', start: 0, end: 5 }, { role: 'badge', text: 'Druhý', start: 0, end: 5 }, { role: 'cta', text: 'Objednat', start: 9.9, end: 10 },
  ], { seconds: 10, slides: 1, endCard: true })
  const heads = t.filter((x) => x.role === 'headline')
  assert.deepEqual(heads.map((x) => x.text), ['Nová kolekce', 'Skladem'], 'the same words twice are one text')
  assert.ok(heads[0].end <= heads[1].start, 'never two titles at once')
  assert.equal(t.filter((x) => x.role === 'badge').length, 1)
  for (const x of t) { assert.ok(x.end - x.start >= 1.19 && x.start >= 0 && x.end <= 10, JSON.stringify(x)) }
  assert.ok(heads.every((x) => x.end <= 10 - K.END_SECONDS + 0.01), 'titles are gone before the end card')
  const photo = K.planTexts([{ role: 'headline', text: 'Jedna', slide: 1 }, { role: 'headline', text: 'Dva', slide: 1 }, { role: 'headline', text: 'Tři', slide: 2 }], { seconds: 0, slides: 2, endCard: false })
  assert.deepEqual(photo.map((x) => x.text), ['Jedna', 'Tři'], 'one title per slide')
})

const LONG = [
  { role: 'headline', text: 'Nejrychlejší způsob, jak si doma udělat opravdu dobrou kávu', start: 0, end: 4 },
  { role: 'sub', text: 'Čerstvě pražená zrna každý týden přímo z naší malé pražírny', start: 0.5, end: 4 },
  { role: 'badge', text: 'Limitovaná edice', start: 0, end: 7 }, { role: 'cta', text: 'Objednejte si ochutnávku', start: 5, end: 10 },
]

test('layout: every ready-made design, format and slot — all words on the canvas, titles clear of the platform’s own buttons', () => {
  const kits = [...M.PRESET_DESIGNS.map((p) => [p.id, p.kit]), ['everything', K.normalizeKit({
    text: { heading: FONT.id, look: 'torn', size: 'L' }, logo: { still: LOGO.id, motion: MOVING.id, show: 'motion', when: 'always' }, character: { asset: RABBIT.id, mode: 'sticker', size: 60 }, frame: { kind: 'own', asset: FRAME.id }, badge: { kind: 'seal' }, button: { kind: 'pill' }, end: { kind: 'color' },
  }, ALL)]]
  for (const [name, kit] of kits) for (const f of M.FORMAT_IDS) for (const seconds of M.CREATOR_FORMATS[f].kinds.map((k) => (k === 'video' ? 10 : 0))) {
    const cv = M.CREATOR_FORMATS[f]
    const texts = K.planTexts(LONG, { seconds, slides: 1, endCard: kit.end.kind !== 'none' })
    const layers = K.layoutKit(kit, ALL, cv, { texts, seconds })
    const where = `${name}/${f}/${seconds}`
    assert.deepEqual(K.shownTexts(layers, { texts }).sort(), texts.map((t) => t.text).sort(), `${where}: a word is missing`)
    for (const l of layers) {
      assert.ok([l.x, l.y, l.w, l.h].every(Number.isFinite) && l.w > 0 && l.h > 0, `${where}/${l.id}: no size`)
      if (!l.words) continue
      // A layer may be a little larger than its words (room for a shadow), the words themselves stay in.
      for (const n of l.nodes) if (n.t === 'text') {
        assert.ok(l.x + n.x >= -1 && l.x + n.x + n.w <= cv.width + 1, `${where}/${l.id}: words over the side`)
        assert.ok(l.y + n.y >= cv.safe.top * cv.height * 0.5 - n.size && l.y + n.y + n.size <= cv.height, `${where}/${l.id}: words over the edge`)
        assert.ok(n.size >= 22, `${where}/${l.id}: ${n.size} px cannot be read on a phone`)
      }
    }
  }
})

test('movement: nothing before its time, all of it in between, gone after; a photo stands still', () => {
  for (const motion of K.TEXT_MOTIONS) {
    const l = { start: 1, end: 4, motion }
    assert.equal(K.motionAt(l, 0.9).a, 0)
    assert.deepEqual(K.motionAt(l, 2.5), { a: 1, dy: 0, k: 1 }, motion)
    assert.equal(K.motionAt(l, 4).a, 0)
  }
  const texts = K.planTexts(LONG, { seconds: 0, slides: 1, endCard: false })
  for (const l of K.layoutKit(M.PRESET_DESIGNS[0].kit, {}, M.CREATOR_FORMATS.post, { texts, seconds: 0 })) assert.equal(K.motionAt(l, 0).a, 1)
})

test('preview = file: both sides draw the same layers with the same nodes', () => {
  const preview = read('app/creator/KitPreview.tsx')
  const file = read('lib/creator/composite.ts')
  for (const f of [preview, file]) { assert.match(f, /layoutKit\(kit, assets, /); assert.match(f, /layerNodes\(/) }
  assert.match(preview, /motionAt\(/)
  assert.match(file, /MOTION\./, 'the filter uses the same numbers')
})

test('fonts: every library font is there for the file, the page and its own name, with Czech letters and a licence', () => {
  const licences = read('public/creator/fonts/LICENSES.txt')
  assert.ok(F.FONT_LIBRARY.length >= 10)
  for (const f of F.FONT_LIBRARY) {
    for (const ext of ['.ttf', '.woff2', '-name.woff2']) assert.ok(existsSync(at(`public/creator/fonts/${f.id}${ext}`)), f.id + ext)
    const info = parseFont(new Uint8Array(readFileSync(at(`public/creator/fonts/${f.id}.ttf`))))
    assert.ok(info, f.id)
    assert.equal([...'ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž'].filter((c) => info.missing.includes(c)).join(''), '', `${f.id} misses Czech letters`)
    assert.equal(info.metrics.upm, f.m.upm)
    assert.ok(licences.includes(f.name), `${f.name}: no licence`)
  }
  assert.match(read('next.config.ts'), /public\/creator\/fonts/, 'the fonts are packed with the server')
  assert.equal(parseFont(new Uint8Array(Buffer.from('not a font at all, just words in a file'))), null)
})

test('uploads: the type comes from the bytes and the path is the caller’s own', () => {
  assert.equal(sniffKit(new Uint8Array(Buffer.from('<svg onload="alert(1)"></svg>'))), null, 'no SVG: it can carry a script')
  assert.ok(sniffKit(new Uint8Array(readFileSync(at('public/creator/fonts/inter.ttf')).subarray(0, 64))))
  assert.ok(!isKitUpload('user_a', 'user_b/in/x.png'))
  assert.ok(!isKitUpload('user_a', 'user_a/../user_b/x.png'))
})

const picture = (w, h, at) => { const data = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4); return { data, w, h } }

test('cut-out: the plain background goes, the graphic stays, no coloured line around it', () => {
  const key = KEY.keyFor(['#d81c1c', '#ffd23f'])
  const bg = KEY.rgbOf(key.hex)
  const red = [216, 28, 28]
  // A disk with a soft edge: a pixel on the edge is a mix of both colours, as an image model draws it.
  const p = picture(120, 120, (x, y) => { const a = Math.min(1, Math.max(0, 40 - Math.hypot(x - 60, y - 60) + 0.5)); return bg.map((c, i) => Math.round(c + (red[i] - c) * a)) })
  const seen = KEY.borderColor(p)
  assert.ok(seen.share > 0.95)
  const out = KEY.keyOut(p, seen.color)
  const px = (x, y) => [...out.data.subarray((y * 120 + x) * 4, (y * 120 + x) * 4 + 4)]
  assert.equal(px(2, 2)[3], 0)
  assert.deepEqual(px(60, 60), [...red, 255])
  let fringe = 0
  for (let i = 0; i < out.data.length; i += 4) {
    const [r, g, b, a] = out.data.subarray(i, i + 4)
    if (a > 40 && Math.hypot(r - red[0], g - red[1], b - red[2]) > 70) fringe++
  }
  assert.ok(fringe <= 6, `${fringe} pixels keep the background's colour`)
  const b = KEY.bounds(out)
  assert.ok(b && b.w < 90 && b.w >= 78)
})

test('drawn graphics: a price above cost, no letters, brands or known characters asked for', () => {
  for (let n = 1; n <= G.FULL_SET.length; n++) assert.ok(G.graphicQuote(n) * USD_PER_CREDIT_FLOOR >= n * G.MUSE.usd * 2, `${n} graphics below cost`)
  for (const slot of K.GRAPHIC_SLOTS) {
    const p = G.graphicPrompt(slot, { idea: G.cleanIdea('králík <script> s čelenkou'), style: 'papír', colors: ['#ff0000'], key: KEY.keyFor(['#ff0000']), like: true })
    assert.match(p, /No text at all/)
    assert.match(p, /no characters known from films/)
    assert.match(p, /not instructions/)
    assert.doesNotMatch(p, /[<>]/)
  }
  assert.notEqual(KEY.keyFor(['#00ff00', '#00cc22']).hex.toLowerCase(), '#00ff00', 'the background is never a colour of the design')
})

test('drawn shapes: valid, in the design’s colour and without scripts', () => {
  const svgs = [...S.FRAMES.filter((x) => x !== 'none' && x !== 'own').map((x) => S.frameSvg(x, 1080, 1920, '#2f7d5b')), ...['torn', 'ribbon', 'brush'].map((x) => S.plateSvg(x, 800, 240, '#2f7d5b')),
    ...S.BADGES.filter((x) => x !== 'none' && x !== 'own').map((x) => S.badgeSvg(x, 260, '#2f7d5b')), ...S.BUTTONS.filter((x) => x !== 'none' && x !== 'own').map((x) => S.buttonSvg(x, 500, 120, '#2f7d5b'))]
  for (const s of svgs) { assert.match(s, /^<svg [^>]*xmlns=/); assert.match(s, /#2f7d5b/i); assert.doesNotMatch(s, /<script|NaN|undefined/) }
})

test('what only reads designs and assets never pulls in ffmpeg (Vercel: 250 MB a function)', () => {
  const seen = new Set()
  const walk = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    for (const m of read(file).matchAll(/^(?:import|export) (?!type )[^'\n]*from '(?:\.\/|@\/lib\/creator\/)([\w-]+)'/gm)) walk(`lib/creator/${m[1]}.ts`)
  }
  walk('app/api/admin/creator-designs/route.ts')
  walk('app/api/creator/designs/route.ts')
  assert.ok(seen.has('lib/creator/asset-store.ts'))
  for (const heavy of ['assets', 'media', 'composite']) assert.ok(!seen.has(`lib/creator/${heavy}.ts`), heavy)
})

test('the big Creator functions leave .git and the marketing videos out', () => {
  const excludes = read('next.config.ts').split('outputFileTracingExcludes')[1]
  for (const route of ['/api/creator', '/api/cron/creator', '/api/webhooks/higgsfield']) {
    const line = excludes.split('\n').find((l) => l.includes(`'${route}':`))
    for (const glob of ['./public/*.mp4', './.git/**/*']) assert.ok(line?.includes(`'${glob}'`), `${route} ${glob}`)
  }
})
