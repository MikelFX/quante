// Content Creator — the look of a design (lib/creator/kit*.ts, key.ts, graphics.ts, font-*.ts): what a
// kit may point at, where the words go, that the preview and the finished file come from the same
// numbers, how a drawn graphic is cut out, and what it costs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const K = await import('../lib/creator/kit.ts')
const M = await import('../lib/creator/model.ts')
const S = await import('../lib/creator/kit-svg.ts')
const X = await import('../lib/creator/kit-text.ts')
const Y = await import('../lib/creator/kit-layout.ts')
const Z = await import('../lib/creator/kit-motion.ts')
const T = await import('../lib/creator/kit-templates.ts')
const { STOCK_LIST } = await import('../lib/creator/stock.ts')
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
const PHOTO = asset(6, 'photo', { w: 1200, h: 900 })
const ALL = Object.fromEntries([LOGO, MOVING, RABBIT, FRAME, FONT, PHOTO].map((a) => [a.id, a]))

const text = (more = {}) => ({ ...K.TEXT, id: 't', text: 'Nová kolekce', ...more })
const image = (more = {}) => ({ ...K.IMAGE, id: 'i', ...more })
const kitOf = (layers, more = {}) => K.normalizeKit({ v: 2, colors: ['#1d1b18', '#ff5e24', '#faf6ee'], fonts: ['inter', 'caveat'], layers, ...more }, ALL)

test('kit: only the owner’s own files, each in a place it was made for; everything else falls back', () => {
  const k = kitOf([
    text({ font: id(9), plate: { kind: 'own', asset: LOGO.id }, fill: { a: 'red' }, cap: 9e9 }), image({ asset: id(9) }), image({ id: 'm', asset: LOGO.id, moving: LOGO.id }), image({ id: 's', asset: PHOTO.id, scene: true }),
    { ...K.FRAME, id: 'f', frame: 'own', asset: RABBIT.id }, { kind: 'script', id: 'x' }, 'nothing', image({ id: 'st', asset: STOCK_LIST[0].id }),
  ], { logo: MOVING.id, moving: MOVING.id, fonts: [FONT.id, 'no-such-font'], back: { kind: 'photo', asset: LOGO.id } })
  const at = (x) => k.layers.find((l) => l.id === x)
  assert.equal(at('t').font, '@0', 'a file that is not the owner’s is not used')
  assert.equal(at('t').plate.kind, 'none', 'a logo is not a plate')
  assert.equal(at('t').fill.a, K.TEXT.fill.a)
  assert.equal(at('t').cap, 420)
  assert.equal(at('i').asset, null)
  assert.deepEqual([at('m').asset, at('m').moving, at('m').logo], [LOGO.id, null, true])
  assert.equal(at('s').scene, false, 'only a character goes into the scene')
  assert.equal(at('f').frame, 'line')
  assert.equal(k.layers.length, 6, 'what is no layer is dropped')
  assert.equal(at('st').asset, STOCK_LIST[0].id, 'the built-in stickers are everybody’s')
  assert.deepEqual([k.logo, k.moving, k.back.kind], [null, MOVING.id, 'sample'])
  assert.deepEqual(k.fonts, [FONT.id, K.DEFAULT_KIT.fonts[1]])
  assert.deepEqual(K.normalizeKit(null, {}), K.normalizeKit({}, {}), 'nothing saved yet = the default look')
  assert.deepEqual(K.kitAssetIds(k).sort(), [LOGO.id, MOVING.id, PHOTO.id, FONT.id].sort())
  assert.equal(K.normalizeKit({ v: 2, layers: Array.from({ length: 90 }, () => text()) }, {}).layers.length, K.LAYER_MAX)
  assert.equal(new Set(kitOf([text(), text(), text()]).layers.map((l) => l.id)).size, 3, 'no id twice')
  assert.deepEqual(K.normalizeKit(k, ALL), k, 'clean stays clean')
})

test('kit: a drawing from the browser is read and written anew, so only numbers come through', () => {
  const k = kitOf([{ ...K.ART, id: 'a', vw: 100, vh: 100, paths: [{ d: 'M0 0L50 0L50 50Z"/><script>alert(1)</script>', fill: { a: '#ff0000' }, line: { w: 0 } }, { d: 'url(#x)', fill: { a: '#ff0000' } }] }])
  assert.equal(k.layers[0].paths.length, 1)
  assert.match(k.layers[0].paths[0].d, /^[MLCQZ\d\s.,-]+$/)
  assert.equal(kitOf([{ ...K.ART, id: 'a', paths: [] }]).layers.length, 0)
})

test('kit: somebody else never gets the author’s logo, photos or uploaded font; their places stay', () => {
  const k = kitOf([text({ font: FONT.id }), image({ id: 'l', logo: true, asset: LOGO.id, moving: MOVING.id }), image({ id: 'p', asset: PHOTO.id }), image({ id: 'r', asset: RABBIT.id })], { logo: LOGO.id, moving: MOVING.id, fonts: [FONT.id, 'caveat'], back: { kind: 'photo', asset: PHOTO.id } })
  const o = K.kitForOthers(k, ALL)
  assert.deepEqual(o.fonts, [K.DEFAULT_KIT.fonts[0], 'caveat'], 'a library font travels')
  assert.deepEqual(K.kitAssetIds(o), [RABBIT.id], 'the graphics are what the design is')
  assert.equal(o.layers.length, k.layers.length)
})

test('words: cleaned, once each, one after another, long enough to read, inside the clip', () => {
  assert.equal(X.cleanOverlay('  Nová\n kolekce 🎉 ', 70), 'Nová kolekce')
  assert.ok(X.cleanOverlay('Ruční výroba z českých dílen každý den', 24).length <= 24)
  assert.doesNotMatch(X.cleanOverlay('Ruční výroba z českých dílen každý den', 24), /[\s,]$/)
  const t = X.planTexts([
    { role: 'headline', text: 'Nová kolekce', start: 0, end: 9 }, { role: 'headline', text: 'nová KOLEKCE', start: 2, end: 9 }, { role: 'headline', text: 'Skladem', start: 1, end: 99 },
    { role: 'badge', text: 'Novinka', start: 0, end: 5 }, { role: 'badge', text: 'Druhý', start: 0, end: 5 }, { role: 'cta', text: 'Objednat', start: 9.9, end: 10 },
  ], { seconds: 10, slides: 1, end: T.END })
  const heads = t.filter((x) => x.role === 'headline')
  assert.deepEqual(heads.map((x) => x.text), ['Nová kolekce', 'Skladem'], 'the same words twice are one text')
  assert.ok(heads[0].end <= heads[1].start, 'never two titles at once')
  assert.equal(t.filter((x) => x.role === 'badge').length, 1)
  for (const x of t) { assert.ok(x.end - x.start >= 1.19 && x.start >= 0 && x.end <= 10, JSON.stringify(x)) }
  assert.ok(heads.every((x) => x.end <= 10 - T.END + 0.01), 'titles are gone before the closing card')
  const photo = X.planTexts([{ role: 'headline', text: 'Jedna', slide: 1 }, { role: 'headline', text: 'Dva', slide: 1 }, { role: 'headline', text: 'Tři', slide: 2 }], { seconds: 0, slides: 2, end: 0 })
  assert.deepEqual(photo.map((x) => x.text), ['Jedna', 'Tři'], 'one title per slide')
  assert.deepEqual(X.planTexts([{ role: 'sub', text: 'x y' }], { seconds: 9, slides: 1, end: 0, roles: ['headline'] }), [], 'no words the design has no place for')
})

const LONG = [
  { role: 'headline', text: 'Nejrychlejší způsob, jak si doma udělat opravdu dobrou kávu', start: 0, end: 4 },
  { role: 'sub', text: 'Čerstvě pražená zrna každý týden přímo z naší malé pražírny', start: 0.5, end: 4 },
  { role: 'badge', text: 'Limitovaná edice', start: 0, end: 7 }, { role: 'cta', text: 'Objednejte si ochutnávku', start: 5, end: 10 },
]

test('layout: every ready design and format — all words are there, on the picture and big enough to read', () => {
  for (const { id: name, kit } of T.KIT_TEMPLATES) for (const f of M.FORMAT_IDS) for (const seconds of M.CREATOR_FORMATS[f].kinds.map((k) => (k === 'video' ? 10 : 0))) {
    const cv = M.CREATOR_FORMATS[f]
    const texts = X.planTexts(LONG, { seconds, slides: 1, end: K.kitEnd(kit), roles: K.kitRoles(kit) })
    const layers = Y.layoutKit(kit, ALL, cv, { texts, seconds })
    const where = `${name}/${f}/${seconds}`
    const flat = (s) => s.toLowerCase().replace(/\s+/g, ' ')
    const said = Y.shownTexts(layers, { texts }).map(flat)
    for (const t of texts) if (kit.layers.some((l) => l.role === t.role && l.on !== (seconds ? 'photo' : 'video') && !l.hide)) assert.ok(said.includes(flat(t.text)), `${where}: „${t.text}“ is missing`)
    for (const l of layers) {
      assert.ok([l.x, l.y, l.w, l.h].every(Number.isFinite) && l.w > 0 && l.h > 0, `${where}/${l.id}: no size`)
      if (!l.words || l.r) continue
      for (const n of l.nodes) if (n.t === 'text' && !n.turn) {
        const wide = X.widthOf(n.text, K.libraryFont(n.font).m, n.size, n.gap ?? 0) // a node has some room to spare
        assert.ok(l.x + n.x >= -1 && l.x + n.x + wide <= cv.width + 1, `${where}/${l.id}: words over the side`)
        assert.ok(l.y + n.y >= -n.size && l.y + n.y + n.size <= cv.height + 1, `${where}/${l.id}: words over the edge`)
        assert.ok(n.size >= 22, `${where}/${l.id}: ${n.size} px cannot be read on a phone`)
      }
    }
  }
})

test('two formats, one design: a place put on 4:5 is found on 9:16 and back', () => {
  for (const b of [{ x: 50, y: 30, w: 40, h: 20, r: 5 }, { x: 20, y: 4, w: 30, h: 10, r: 0 }, { x: 80, y: 92, w: 30, h: 10, r: -8 }]) for (const kind of ['shape', 'text']) {
    const back = Y.postBox(Y.tallBox(b, kind), kind)
    for (const k of ['x', 'y', 'w', 'h', 'r']) assert.ok(Math.abs(back[k] - b[k]) < 0.05, `${kind} ${k}: ${back[k]} ≠ ${b[k]}`)
  }
})

test('movement: what the browser calculates is what ffmpeg is told; a photo stands still', () => {
  // The written expression read back as JavaScript, at many moments: the same number.
  const FN = 'const min=Math.min,max=Math.max,pow=Math.pow,sin=Math.sin,cos=Math.cos,abs=Math.abs,exp=Math.exp,sqrt=Math.sqrt,floor=Math.floor,PI=Math.PI,mod=(a,b)=>a%b,lt=(a,b)=>+(a<b),lte=(a,b)=>+(a<=b),gt=(a,b)=>+(a>b),gte=(a,b)=>+(a>=b),between=(a,b,c)=>+(a>=b&&a<=c),iff=(c,a,b)=>c?a:b;'
  const cv = M.CREATOR_FORMATS.reel
  let checked = 0
  for (const kind of Z.ENTERS) for (const out of ['none', Z.EXITS[(Z.ENTERS.indexOf(kind) + 3) % Z.EXITS.length]]) for (const loop of Z.LOOPS) {
    const l = { x: 100, y: 300, w: 500, h: 200, r: 0, start: 1, end: 6, anim: { in: kind, inD: 0.5, out, outD: 0.4, loop, amp: 60, every: 2 }, steps: kind === 'type' ? [0.2, 0.5, 1] : undefined }
    const m = Z.movesOf(l, cv, 9)
    for (const part of ['dx', 'dy', 'k', 'turn', 'across', 'up']) if (m[part]) {
      const f = new Function('t', `${FN} return ${m[part].s.replace(/\bif\(/g, 'iff(')}`)
      for (let t = 0; t <= 9; t += 0.37) { assert.ok(Math.abs(f(t) - m[part].v(t)) < 0.02 * Math.max(1, Math.abs(f(t))), `${kind}/${out}/${loop}.${part} at ${t}: ${f(t)} ≠ ${m[part].v(t)}`); checked++ }
    }
    assert.equal(Z.poseAt(l, m, 0.9).a, 0, 'not there before its time')
    assert.equal(Z.poseAt(l, m, 6.1).a, 0, 'gone after it')
    if (loop === 'none') { const p = Z.poseAt(l, m, 3.5); assert.ok(p.a === 1 && Math.abs(p.dx) + Math.abs(p.dy) + Math.abs(p.k - 1) + Math.abs(p.r) < 0.01, `${kind}: at rest in between`) }
  }
  assert.ok(checked > 1000)
  const still = Z.movesOf({ x: 0, y: 0, w: 9, h: 9, r: 0, start: 0, end: 0, anim: { ...K.STILL, in: 'pop', loop: 'spin' } }, cv, 0)
  assert.ok(Object.values(still).every((x) => x === null))
})

test('preview = file: both sides draw the same layers with the same nodes', () => {
  const preview = read('app/creator/KitPreview.tsx')
  const file = read('lib/creator/composite.ts')
  for (const f of [preview, file]) { assert.match(f, /layoutKit\(kit, assets, /); assert.match(f, /layerNodes\(/); assert.match(f, /movesOf\(/) }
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

test('drawn shapes: every one is valid, in the design’s colour and without scripts', () => {
  const fill = { a: '#2f7d5b', b: null, oa: 100, ob: 100, angle: 90 }
  const [line, shadow] = [{ w: 0, c: '#000000' }, { kind: 'none', c: '#000000', size: 40 }]
  const svgs = [
    ...S.FRAMES.filter((x) => x !== 'own').map((x) => S.frameSvg(x, 1080, 1920, '#2f7d5b')),
    ...S.PLATES.filter((x) => !['none', 'own', 'lines'].includes(x)).map((x) => S.plateSvg(x, 800, 240, fill, line, 10, 10)),
    ...S.SHAPES.flatMap((x) => [0, 50, 100].map((detail) => S.shapeSvg(x, 300, 200, { fill, line, radius: 20, detail, shadow, u: 10 }).svg)),
  ]
  assert.ok(svgs.length > 60)
  for (const s of svgs) { assert.match(s, /^<svg [^>]*xmlns=/); assert.match(s, /#2f7d5b/i); assert.doesNotMatch(s, /<script|NaN|undefined|Infinity/) }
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
