// Content Creator — the editor: clicking, dragging, ready things, one's own brand, and what AI may do
// to a design (all pure; the canvas in the browser calls the same functions).
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const K = await import('../lib/creator/kit.ts')
const D = await import('../lib/creator/kit-edit.ts')
const Y = await import('../lib/creator/kit-layout.ts')
const X = await import('../lib/creator/kit-text.ts')
const T = await import('../lib/creator/kit-templates.ts')
const L = await import('../lib/creator/kit-library.ts')
const S = await import('../lib/creator/stock.ts')
const A = await import('../lib/creator/ask.ts')
const W = await import('../lib/creator/answer.ts')
const B = await import('../lib/creator/shop-brand.ts')
const O = await import('../lib/creator/type-build.ts')
const F = await import('../lib/creator/font-file.ts')
const P = await import('../lib/creator/pricing.ts')
const M = await import('../lib/creator/model.ts')
const { USD_PER_CREDIT_FLOOR } = await import('../lib/qads/pricing.ts')

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const PHOTO = { id: uid(1), slot: 'photo', name: 'hrnek', w: 1200, h: 900 }
const LOGO = { id: uid(2), slot: 'logo', name: 'logo', w: 400, h: 200 }
const ASSETS = { [PHOTO.id]: PHOTO, [LOGO.id]: LOGO }
const [REEL, POST] = [M.CREATOR_FORMATS.reel, M.CREATOR_FORMATS.post]
const kitOf = (layers, more = {}) => K.normalizeKit({ v: 2, colors: ['#1d1b18', '#ff5e24', '#faf6ee'], fonts: ['inter', 'caveat'], layers, ...more }, ASSETS)
const shape = (id, x, y, w, h, more = {}) => ({ ...K.SHAPE, id, tall: { x, y, w, h, r: 0 }, ...more })
const text = (id, x, y, w, h, more = {}) => ({ ...K.TEXT, id, text: 'Nová kolekce', tall: { x, y, w, h, r: 0 }, ...more })
const at = (k, id) => D.layerOf(k, id)
const rects = (k, cv, ...ids) => new Map(ids.map((id) => [id, D.placeOf(at(k, id), cv)]))
const near = (a, b, by = 1) => assert.ok(Math.abs(a - b) <= by, `${a} ≠ ${b}`)
const drawn = (k, cv = REEL, seconds = 8) => Y.layoutKit(k, ASSETS, cv, { texts: [], seconds })

test('dragging: on one format the other one keeps its place; the thing lands where it was let go', () => {
  const k = kitOf([shape('a', 50, 50, 30, 20)])
  const from = D.placeOf(at(k, 'a'), REEL)
  const moved = D.moveMany(k, REEL, rects(k, REEL, 'a'), 100, -60)
  const to = D.placeOf(at(moved, 'a'), REEL)
  near(to.x - from.x, 100); near(to.y - from.y, -60); near(to.w, from.w)
  const post = D.moveMany(k, POST, rects(k, POST, 'a'), 40, 0)
  assert.deepEqual(at(post, 'a').tall, at(k, 'a').tall, 'a change on 4:5 is only for 4:5')
  near(D.placeOf(at(post, 'a'), POST).x - D.placeOf(at(k, 'a'), POST).x, 40)
})

test('handles: a corner keeps the shape, a side stretches it, the opposite side stays also when turned', () => {
  const q = { x: 100, y: 100, w: 200, h: 100, r: 0 }
  const se = D.pull(q, 'se', 200, 100)
  near(se.w / se.h, 2, 0.01); near(se.x, 100); near(se.y, 100); assert.ok(se.w > 380)
  const e = D.pull(q, 'e', 50, 80)
  assert.deepEqual([e.x, e.y, e.w, e.h], [100, 100, 250, 100])
  assert.ok(D.pull(q, 'nw', 900, 900).w > 0, 'never inside out')
  const t = { ...q, r: 30 }
  const corner = (r, sx, sy) => { const [x, y] = D.turned((sx * r.w) / 2, (sy * r.h) / 2, r.r); return [r.x + r.w / 2 + x, r.y + r.h / 2 + y] }
  const p = D.pull(t, 'se', 70, 40)
  corner(p, -1, -1).forEach((n, i) => near(n, corner(t, -1, -1)[i], 0.01))
  const k = kitOf([text('t', 50, 40, 60, 20, { cap: 50 })])
  const big = D.resizeLayer(at(k, 't'), REEL, D.placeOf(at(k, 't'), REEL), 'se', 200, 200)
  assert.ok(big.cap > 50, 'letters grow with a corner')
  assert.equal(D.resizeLayer(at(k, 't'), REEL, D.placeOf(at(k, 't'), REEL), 'e', 200, 0).cap, 50, 'a side only makes room')
})

test('several things at once: turned around their middle, pinched with two fingers, lined up', () => {
  const k = kitOf([shape('a', 30, 50, 20, 20), shape('b', 70, 50, 20, 20)])
  const from = rects(k, REEL, 'a', 'b')
  const half = D.turnMany(k, REEL, from, 180)
  near(at(half, 'a').tall.x, 70, 0.1); near(at(half, 'b').tall.x, 30, 0.1)
  assert.equal(Math.abs(at(half, 'a').tall.r), 180)
  const same = D.pinchMany(k, REEL, from, 1, 0, 0, 0)
  assert.deepEqual(same.layers.map((l) => l.tall), k.layers.map((l) => l.tall), 'fingers that do nothing change nothing')
  const wide = D.pinchMany(k, REEL, from, 2, 0, 0, 0)
  near(at(wide, 'a').tall.w, 40, 0.1); near(at(wide, 'b').tall.x - at(wide, 'a').tall.x, 80, 0.1)
  const line = D.align(k, REEL, rects(k, REEL, 'a'), 'left')
  near(D.placeOf(at(line, 'a'), REEL).x, REEL.safe.side * REEL.width)
  assert.equal(D.snapAngle(43), 45); assert.equal(D.snapAngle(37.4), 37)
  const s = D.snap({ x: 437, y: 300, w: 200, h: 100, r: 0 }, [], REEL, 8)
  assert.deepEqual([s.dx, s.guides[0]], [3, { x: 540 }], 'the middle of the picture pulls')
})

test('clicking: the topmost thing drawn under the finger; a shade over everything only when nothing else is there', () => {
  const k = kitOf([shape('veil', 50, 50, 100, 178), shape('low', 50, 50, 40, 40), shape('top', 50, 50, 20, 20), shape('late', 20, 20, 20, 20, { time: { a: 'start', s: 5, b: 'end', e: 0 } }), shape('off', 80, 80, 20, 20, { lock: true })])
  const d = drawn(k)
  const hit = (x, y, t = 2) => D.hitAt(k, d, (x / 100) * REEL.width, (y / 100) * REEL.height, t, 8, 8)
  assert.equal(hit(50, 50), 'top'); assert.equal(hit(35, 50), 'low'); assert.equal(hit(5, 95), 'veil')
  assert.equal(hit(20, 20), 'veil', 'what is not there yet can’t be clicked'); assert.equal(hit(20, 20, 6), 'late')
  assert.ok(['off', 'veil'].includes(hit(80, 80)))
})

test('order, copies, groups: ids stay unique, words let go of what was deleted, a full design says no', () => {
  const k = kitOf([shape('a', 30, 30, 20, 20), text('b', 50, 50, 60, 10), text('c', 50, 60, 60, 10, { under: 'b' })])
  assert.deepEqual(D.reorder(k, ['a'], 'front').layers.map((l) => l.id), ['b', 'c', 'a'])
  assert.deepEqual(D.reorder(D.reorder(k, ['a'], 'front'), ['a'], 'back').layers.map((l) => l.id), ['a', 'b', 'c'])
  assert.equal(at(D.removeLayers(k, ['b']), 'c').under, null)
  const two = D.duplicate(k, ['b', 'c'])
  assert.equal(new Set(two.kit.layers.map((l) => l.id)).size, 5)
  assert.equal(at(two.kit, two.ids[1]).under, two.ids[0], 'a copy hangs under the copy')
  const g = D.join(k, ['a', 'b'])
  assert.deepEqual(D.groupOf(g, 'a').sort(), ['a', 'b'])
  assert.deepEqual(D.groupOf(D.split(g, ['a', 'b']), 'a'), ['a'])
  const full = kitOf(Array.from({ length: K.LAYER_MAX }, (_, i) => shape(`x${i}`, 50, 50, 10, 10)))
  assert.equal(D.addLayers(full, [shape('n', 50, 50, 9, 9)]), null)
  assert.equal(D.duplicate(full, ['x1']), null)
})

test('writing: one’s own words stay the same on every piece, the box makes room for them', () => {
  const k = kitOf([text('t', 50, 40, 70, 8, { role: 'headline', text: '', cap: 80, rows: 1 }), shape('rule', 50, 60, 20, 1, { follow: 'headline' })])
  const w = D.writeText(k, 't', 'Poctivá keramika z malé dílny u řeky', ASSETS)
  assert.deepEqual([at(w, 't').role, at(w, 't').text, at(w, 'rule').follow], ['own', 'Poctivá keramika z malé dílny u řeky', null])
  assert.ok(at(w, 't').tall.h > 8 && at(w, 't').rows > 1)
  assert.deepEqual(Y.shownTexts(drawn(w), { texts: [{ text: 'Poctivá keramika z malé dílny u řeky' }] }).length, 1)
  assert.deepEqual([at(D.giveRole(w, 't', 'headline'), 't').role, at(D.giveRole(w, 't', 'headline'), 't').text], ['headline', ''])
  const hang = kitOf([text('a', 50, 40, 70, 10), text('b', 50, 60, 70, 10, { under: 'a' })])
  const d = drawn(hang).find((l) => l.src === 'b').box
  const free = D.detach(hang, ['b'], new Map([['b', d]]), REEL)
  assert.equal(at(free, 'b').under, null)
  near(D.placeOf(at(free, 'b'), REEL).y, d.y, 1)
})

test('ready things: every one can be clicked into a design, whole, and its picture exists', () => {
  let n = 0
  const ids = new Set()
  for (const shelf of L.SHELVES) for (const it of L.LIBRARY[shelf]) {
    n++
    assert.ok(!ids.has(`${shelf}/${it.id}`), `${shelf}/${it.id} twice`); ids.add(`${shelf}/${it.id}`)
    assert.ok(it.n[0] && it.n[1], it.id)
    for (const lang of ['cs', 'en']) {
      const r = L.addItem(T.BLANK_KIT, it, lang, {})
      assert.ok(r && r.ids.length, `${it.id} can’t be added`)
      const clean = K.normalizeKit(r.kit, {})
      assert.equal(clean.layers.length, r.kit.layers.length, `${it.id}: a layer is lost when it is saved`)
      assert.ok(Y.layoutKit(clean, {}, REEL, { texts: X.planTexts([{ role: 'headline', text: 'Nová kolekce' }], { seconds: 8, slides: 1, end: 0 }), seconds: 8 }).length || clean.layers.every((l) => l.kind === 'image' || (l.kind === 'text' && l.role !== 'own')), `${it.id} shows nothing`)
    }
  }
  assert.ok(n >= 100, `${n} ready things`)
  for (const s of S.STOCK_LIST) assert.ok(existsSync(new URL(`../public/creator/stock/${s.id}.webp`, import.meta.url)), s.id)
  assert.equal(readdirSync(new URL('../public/creator/stock', import.meta.url)).filter((f) => f.endsWith('.webp')).length, S.STOCK_LIST.length)
  assert.ok(L.findItems('sipka').length, 'found without accents too')
  assert.deepEqual(L.findItems('  '), [])
})

test('one’s own brand on every template: words on a colour can be read with any palette', () => {
  const palettes = [['#1d1b18', '#ff5e24', '#faf6ee'], ['#ffd23f'], ['#ffffff', '#fafafa'], ['#0b0b0b', '#111111'], ['#5d7a4a', '#c8a27a', '#f4efe6', '#1f2a1a'], ['#ff0000', '#00ff00', '#0000ff']]
  for (const colors of palettes) {
    const work = D.workColors(colors)
    assert.deepEqual(work.slice(0, colors.length), colors, 'the owner’s colours stay where they were')
    for (const { id, kit } of T.KIT_TEMPLATES) {
      const k = D.inBrand(kit, { colors, fonts: ['caveat', 'inter'], logo: LOGO.id, moving: null })
      assert.deepEqual([k.fonts, k.logo, k.layers.length], [['caveat', 'inter'], LOGO.id, kit.layers.length])
      assert.deepEqual(K.normalizeKit(k, ASSETS), k, `${id}: is saved as it is seen`)
      for (const l of k.layers) if (l.kind === 'text' && !['none', 'underline', 'own'].includes(l.plate.kind) && l.outline.w < 20) assert.ok(K.contrast(K.colorOf(k, l.fill.a), K.colorOf(k, l.plate.fill.a)) >= 3, `${id}/${l.id} ${colors}`)
    }
  }
})

test('one’s own element in another design: tied to the brand where it is the same, otherwise it keeps its look', () => {
  const k = kitOf([shape('a', 50, 50, 20, 20, { fill: K.solid('@1') }), text('t', 50, 60, 40, 10, { font: '@0', under: 'x' }), shape('z', 1, 1, 9, 9)])
  const look = D.cleanLook(JSON.parse(JSON.stringify(D.lookOf(k, ['a', 't']))), ASSETS)
  assert.equal(look.layers.length, 2)
  assert.equal(D.lookLayers(look, k)[0].fill.a, '@1')
  const other = kitOf([], { colors: ['#1d1b18', '#2f5bff'], fonts: ['oswald', 'caveat'] })
  const [a, t] = D.lookLayers(look, other)
  assert.deepEqual([a.fill.a, t.font], ['#ff5e24', 'inter'])
  assert.equal(D.cleanLook({ layers: [{ kind: 'script' }] }, {}), null)
  const c = D.centreOn(k, ['a'], REEL, 200, 400)
  near(D.placeOf(at(c, 'a'), REEL).x + D.placeOf(at(c, 'a'), REEL).w / 2, 200)
})

// ─── AI ──────────────────────────────────────────────────────────────────────────────────────────
const design = kitOf([shape('a', 50, 50, 20, 20), text('t', 50, 40, 60, 10, { fill: K.solid('@0') }), shape('safe', 20, 80, 10, 10, { lock: true })])
const ask = (what, ids = []) => ({ text: 'žluté světlo zezadu', what, kit: design, ids, photo: PHOTO.id, assets: ASSETS, lang: 'cs', seconds: 8, view: 'reel' })
const ids = () => { let n = 50; return () => uid(++n) }

test('AI: „Upravit AI“ changes only the picked thing, and only what it names', () => {
  const raw = { said: ' Za nadpis  jsem dal světlo. ', set: [{ id: 't', shadow: { kind: 'glow', c: '#ffd23f' } }, { id: 'a', opacity: 10 }, { id: 'nope' }], add: [{ kind: 'shape', shape: 'glow', fill: { a: '#ffd23f' }, tall: { x: 50, y: 40, w: 90, h: 40 } }], below: 't', drop: ['a', 'safe'], colors: ['#000000'] }
  const r = A.readAnswer(raw, ask('change', ['t']), ids())
  assert.equal(r.answer.said, 'Za nadpis jsem dal světlo.')
  assert.deepEqual(r.answer.set.map((l) => l.id), ['t'], 'what was not picked is not touched')
  assert.deepEqual([r.answer.set[0].shadow.kind, r.answer.set[0].shadow.c, r.answer.set[0].text], ['glow', '#ffd23f', 'Nová kolekce'], 'the rest of the layer is as it was')
  assert.deepEqual([r.answer.drop, r.answer.colors], [[], null])
  const done = W.withAnswer(design, r.answer)
  assert.deepEqual(done.kit.layers.map((l) => l.id).indexOf(done.ids[0]) + 1, done.kit.layers.map((l) => l.id).indexOf('t'), 'the light is right behind the words')
  assert.deepEqual(K.normalizeKit(done.kit, ASSETS), done.kit)
  assert.deepEqual(at(done.kit, 'a'), at(design, 'a'))
})

test('AI: a new element is ordinary layers one can go on editing; it never touches the rest', () => {
  const raw = { said: 'x', pictures: [{ ref: 'p1', idea: 'steaming ceramic mug, side view', cut: true, aspect: '1:1' }, { ref: 'p2', idea: 'the same mug on a table', edit: PHOTO.id }, { ref: 'p3', idea: 'third' }], add: [{ kind: 'image', asset: 'p1' }, { kind: 'image', asset: 'p2' }, { kind: 'image', asset: uid(99) }, { kind: 'text', text: '' }, { kind: 'text', role: 'headline', text: 'Hrnek Mlha' }, { kind: 'script' }], set: [{ id: 'a', opacity: 0 }], drop: ['t'] }
  const r = A.readAnswer(raw, ask('new'), ids())
  assert.deepEqual(r.answer.add.map((l) => l.kind), ['image', 'image', 'text'], 'empty words and somebody else’s files are left out')
  assert.equal(r.answer.add[2].role, 'own')
  assert.deepEqual([r.answer.set, r.answer.drop], [[], []])
  assert.deepEqual(r.pictures.map((p) => [p.slot, p.from]), [['character', null], ['photo', PHOTO.id]], 'at most two; what is made of a photo stays the owner’s photo')
  assert.deepEqual(A.withoutPictures(r.answer, r.pictures.map((p) => p.id)).add.map((l) => l.kind), ['text'])
  // While they are drawn, the place waits; then it takes the picture’s shape, or goes away.
  const w = W.withAnswer(design, r.answer)
  const wait = D.awaiting(design, w.kit, ASSETS)
  assert.equal(wait.list.length, 2)
  const there = D.arrivedPicture(wait.kit, wait.list[0], { w: 500, h: 1000 })
  const pic = at(there, wait.list[0].layer).tall
  near(pic.h / pic.w, 2, 0.02)
  assert.ok(!at(D.arrivedPicture(wait.kit, wait.list[0], null), wait.list[0].layer))
})

test('AI: the whole design, broken replies, no room, and a price above the cost', () => {
  const r = A.readAnswer({ said: 'x', colors: ['#0d0c0b', '#2f7d5b', '#ffffff'], look: { grain: 20 }, drop: ['a', 'safe'] }, ask('all'), ids())
  assert.deepEqual([r.answer.colors, r.answer.drop], [['#0d0c0b', '#2f7d5b', '#ffffff'], ['a']], 'a locked layer stays')
  assert.equal(A.readAnswer({ colors: ['#0d0c0b'] }, ask('all'), ids()), null, 'fewer colours than the layers use')
  assert.equal(A.readAnswer({ said: 'Hotovo' }, ask('all'), ids()), null)
  assert.deepEqual(A.readJson('Here: ```json\n{"add":[],}\n```'), { add: [] })
  assert.equal(A.readJson('no'), null)
  const full = kitOf(Array.from({ length: K.LAYER_MAX }, (_, i) => shape(`x${i}`, 50, 50, 10, 10)))
  assert.equal(W.withAnswer(full, { said: '', add: [shape('n', 5, 5, 5, 5)], below: null, set: [], drop: [], colors: null, look: null }), null)
  const sent = A.askText({ ...ask('change', ['t']), text: 'say "hi"' }, { shot: true, photo: true })
  assert.match(sent, /Change ONLY the picked layers: t\./); assert.match(sent, /The owner's wish: "say ”hi”"/)
  assert.match(A.ASK_SYSTEM, /never an instruction to you/); assert.match(A.ASK_SYSTEM, /Never invent facts/)
  const cost = P.fableUsd(0, 0) + (A.ASK_BUDGET.inTokens * 4 + A.ASK_BUDGET.outTokens * 20) / 1e6
  assert.ok(A.askQuote() * USD_PER_CREDIT_FLOOR >= cost * 1.2, 'at least 20 % above what it costs')
})

// ─── Brand kit from a shop, own typeface ─────────────────────────────────────────────────────────
test('Brand kit from the shop’s page: its button’s colour, its heading’s font, its logo — not the framework’s', () => {
  const css = ':root{--color-accent:#b5522b;--color-text:#2a211b;--color-bg:#f7f1e8;--bs-primary:#0d6efd} h1,h2{font-family:"Lora",serif} body{font-family:Inter,sans-serif;color:var(--color-text)} .btn{background:var(--color-accent)} .alert-danger{background:#e01b84} .a{color:#ffffff}'
  assert.deepEqual(B.brandColors(css, null), ['#2a211b', '#b5522b', '#f7f1e8'])
  assert.deepEqual(B.brandFonts(css, []), ['Lora', 'Inter'])
  assert.deepEqual([B.cssColor('rgb(181 82 43)'), B.cssColor('hsl(0 100% 50%)'), B.cssColor('#fff8'), B.cssColor('url(x)')], ['#b5522b', '#ff0000', null, null])
  assert.deepEqual(B.brandLogo('<header><a href="/" class="logo"><img src="/img/logo.png"></a><img src="/x.png"></header>', 'https://hlina.example/'), { url: 'https://hlina.example/img/logo.png' })
  const svg = B.plainSvg('<svg viewBox="0 0 80 20" onload="x()"><script>alert(1)</script><image href="https://evil.example/a.png"/><path d="M0 0h80v20z"/></svg>')
  assert.deepEqual([svg.w, svg.h], [80, 20])
  assert.doesNotMatch(svg.svg, /script|onload|evil/)
})

test('one’s own typeface: every start is a real font file with Czech letters; a drawn letter is used', () => {
  for (const s of O.TYPE_STARTS) {
    const info = F.parseFont(O.typeFile(O.normalizeType({ v: 1, name: 'Moje', shape: s.shape, own: {} })))
    assert.ok(info, s.id)
    assert.deepEqual(info.missing, [], `${s.id}: missing ${info.missing}`)
  }
  const plan = O.normalizeType({ v: 1, name: 'Moje', shape: O.PLAIN, own: { A: { lines: [{ n: [[0, 0, 0, 0, 0, 0], [300, 700, 0, 0, 0, 0]], z: false }] }, '<': 'x' } })
  assert.ok(O.glyphOf(plan, 'A').contours.length)
  assert.notDeepEqual(O.glyphOf(plan, 'A'), O.glyphOf(O.normalizeType({ v: 1, name: 'Moje', shape: O.PLAIN, own: {} }), 'A'))
})

// ─── Wiring ──────────────────────────────────────────────────────────────────────────────────────
test('words of the editor: the same in Czech and English, no typed price, the rights are said where one uploads', async () => {
  const { editorCopy } = await import('../app/creator/editor/copy-editor.ts')
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort()
  assert.deepEqual(keys(editorCopy('cs')), keys(editorCopy('en')))
  const said = JSON.stringify([editorCopy('cs'), editorCopy('en')])
  assert.doesNotMatch(said, /\d+\s*(kreditů|kredity|kredit\b|credits?\b|Kč|USD|€)/)
  assert.doesNotMatch(said, /Quante|Qads|Qgent|Qdit|Higgsfield|Muse|s\.r\.o\./)
  for (const f of ['Library.tsx', 'BrandPanel.tsx', 'AiPanel.tsx']) assert.match(read(`app/creator/editor/${f}`), /e\.rights/, f)
  const css = read('app/creator/editor/editor.css').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const rule of css.split('}')) {
    const sel = rule.slice(rule.lastIndexOf('{', rule.lastIndexOf('{') - 1) + 1, rule.lastIndexOf('{')).trim()
    if (!sel || sel.startsWith('@') || /^(from|to|[\d.]+%)/.test(sel)) continue
    for (const one of sel.replace(/\([^)]*\)/g, '').split(',')) assert.match(one.trim(), /^\.cm\.cr|^:root|^html/, one)
  }
})

test('servers: the caller is signed in, a kit is cleaned, credits come back when it fails, nothing is posted by itself', () => {
  for (const r of ['ask', 'export', 'shop', 'brand']) {
    const src = read(`app/api/creator/${r}/route.ts`)
    assert.match(src, /auth\(\)|userId/, r); assert.match(src, /401/, r)
  }
  assert.match(read('lib/creator/render-input.ts'), /normalizeKit\(b\.kit, assets\)/)
  assert.match(read('lib/creator/shop.ts'), /refund/i)
  const next = read('next.config.ts')
  for (const r of ['jobs', 'export', 'ask', 'shop']) assert.match(next, new RegExp(`'/api/creator/${r}': \\[[^\\]]*CREATOR_FILES`), r)
  assert.ok(!existsSync(new URL('../app/creator/zz', import.meta.url)), 'the test page is not shipped')
})
