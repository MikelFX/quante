// Qads liquid look (app/qads/liquid, owner 2026-12-07: „skleněné a průhledné políčka pro texty a
// rtuť reálná místo hlavních nadpisů… animace s rtutí“): mercury headings over real text, a studio
// of glass cubes behind the page, glass panels. The maths is pure and tested here; the stylesheet
// must stay scoped to /qads, use tokens only and go quiet when motion is off.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const F = await import('../app/qads/liquid/field.ts')
const M = await import('../app/qads/liquid/motion.ts')
const C = await import('../app/qads/liquid/cubes.ts')
const P = await import('../app/qads/liquid/pace.ts')
const { LIQUID_PROMISE_SCRIPT } = await import('../app/qads/liquid/promise.ts')

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const css = read('../app/qads/qads-liquid.css')
const tokens = read('../packages/ui/styles/app-tokens.css')
const client = read('../app/qads/QadsGeneratorClient.tsx')
const LIQUID_DIR = new URL('../app/qads/liquid/', import.meta.url)
const liquidFiles = readdirSync(LIQUID_DIR).map((n) => [n, readFileSync(new URL(n, LIQUID_DIR), 'utf8')])
const near = (a, b, eps) => Math.abs(a - b) <= eps

// ─── the liquid field ───────────────────────────────────────────────

test('a Gaussian is built from three odd boxes of the right spread', () => {
  for (const sigma of [0.8, 1.05, 2.5, 4.2, 9, 20]) {
    const boxes = F.gaussBoxes(sigma)
    assert.equal(boxes.length, 3)
    for (const b of boxes) assert.ok(Number.isInteger(b) && b >= 1 && b % 2 === 1, `odd box, got ${b}`)
    // variance of a box of width w is (w² − 1) / 12; three in a row add up
    const variance = boxes.reduce((s, w) => s + (w * w - 1) / 12, 0)
    if (sigma >= 2) assert.ok(near(Math.sqrt(variance), sigma, sigma * 0.12), `sigma ${sigma} → ${Math.sqrt(variance)}`)
  }
})

test('the blur keeps the ink, puts .5 on an outline and leaves the source alone', () => {
  const w = 64, h = 48
  const src = new Float32Array(w * h)
  for (let y = 16; y < 32; y++) for (let x = 20; x < 44; x++) src[y * w + x] = 1
  const before = Float32Array.from(src)
  const out = F.gaussBlur(src, w, h, 3)
  assert.deepEqual(src, before)
  const sum = (a) => a.reduce((s, v) => s + v, 0)
  assert.ok(near(sum(out), sum(src), sum(src) * 0.01), 'no ink lost inside the image')
  // far inside: full, far outside: empty, on the straight edge between x = 19 and 20: half
  assert.ok(out[24 * w + 32] > 0.97)
  assert.ok(out[4 * w + 4] < 0.01)
  assert.ok(near((out[24 * w + 19] + out[24 * w + 20]) / 2, 0.5, 0.03))
  for (const v of out) assert.ok(v >= -1e-6 && v <= 1 + 1e-6)
  // too small a blur is a plain copy (a new array)
  const same = F.gaussBlur(src, w, h, 0.2)
  assert.deepEqual(same, src)
  assert.notEqual(same, src)
})

test('the field keeps every line to its own rows; where two meet the fuller one wins', () => {
  const w = 40, h = 30
  const line = (from, to) => { const m = new Float32Array(w * 12); for (let y = 3; y < 9; y++) for (let x = from; x < to; x++) m[y * w + x] = 1; return m }
  const a = { mask: line(4, 20), sigma: 1.2, wide: 3, y0: 2, rows: 12 }
  const tint = line(24, 36)
  const b = { mask: line(10, 36), tint, sigma: 1.2, wide: 3, y0: 14, rows: 12 }
  const out = F.composeField([a, b], w, h)
  assert.equal(out.length, w * h * 3)
  const at = (x, y, ch) => out[(y * w + x) * 3 + ch]
  assert.ok(at(12, 8, 0) > 0.9 && at(12, 20, 0) > 0.9, 'both lines are there')
  assert.ok(at(12, 0, 0) < 0.05 && at(2, 26, 0) < 0.05, 'nothing where no line reaches')
  assert.ok(at(30, 20, 2) > 0.9 && at(14, 20, 2) < 0.05, 'only the <em> part is tinted')
  assert.equal(at(12, 8, 2), 0)
  // the wide field is the softer one: lower in the middle of a thin stroke, higher just outside it
  assert.ok(at(12, 8, 1) < at(12, 8, 0))
  assert.ok(at(12, 1, 1) >= at(12, 1, 0))
  // overlapping layers: max, not sum
  const twice = F.composeField([a, { ...a }], w, h)
  assert.deepEqual(twice, F.composeField([a], w, h))
  // a layer that does not fit is skipped, never an exception
  assert.deepEqual(F.composeField([{ ...a, y0: 400 }], w, h), new Float32Array(w * h * 3))
  assert.deepEqual(F.composeField([{ ...a, mask: new Float32Array(5) }], w, h), new Float32Array(w * h * 3))
})

test('edges stay readable at small sizes and the texture stays within its budget', () => {
  assert.equal(F.surfaceSigma(20), 1.05)
  assert.ok(F.surfaceSigma(200) > F.surfaceSigma(54))
  assert.ok(F.surfaceSigma(54, 1.5) > F.surfaceSigma(54))
  for (const size of [24, 36, 54, 120, 200]) assert.ok(F.wideSigma(size) >= 2.4 * F.surfaceSigma(size) - 1e-9)
  // a small heading gets more texels per px, a huge stage never passes the cap
  assert.ok(F.fieldScale(1.05, 600, 80) > F.fieldScale(4.2, 600, 80))
  assert.ok(F.fieldScale(1.05, 600, 80) <= 3)
  assert.ok(F.fieldScale(4.2, 600, 80) >= 1)
  assert.ok(F.fieldScale(1.05, 3000, 400) * 3000 <= 2048 + 1e-6)
  assert.ok(F.fieldScale(4.2, 1200, 500, 1024) * 1200 <= 1024 + 1e-6)
})

test('runs of ink along a baseline', () => {
  const w = 20
  const m = new Float32Array(w * 2)
  for (const x of [2, 3, 4, 5, 9, 12, 13, 14, 18, 19]) m[w + x] = 1
  assert.deepEqual(F.inkSpans(m, w, 1), [[2, 6], [12, 15], [18, 20]])
  assert.deepEqual(F.inkSpans(m, w, 1, 1), [[2, 6], [9, 10], [12, 15], [18, 20]])
  assert.deepEqual(F.inkSpans(m, w, 0), [])
})

// ─── what moves ─────────────────────────────────────────────────────

const WM = { x0: 100, x1: 700, base: 300, cap: 140, size: 200, shear: 0.2, spans: [[110, 250], [300, 420], [470, 560], [600, 690]] }
const CLAIM = { x0: 220, x1: 600, base: 380, cap: 38, size: 54, shear: 0, spans: [[220, 600]] }

test('lines pour in one after another and stay full', () => {
  assert.equal(M.fillAt(0, 0), 0)
  assert.equal(M.fillAt(0.4, 1), 0)
  assert.equal(M.fillAt(M.fillEnd(1), 0), 1)
  for (const n of [1, 2, 3, 5]) for (let i = 0; i < n; i++) assert.equal(M.fillAt(M.fillEnd(n), i), 1, `line ${i} of ${n}`)
  for (const line of [0, 1, 2]) {
    let last = 0
    for (let t = 0; t < 4; t += 0.05) {
      const v = M.fillAt(t, line)
      assert.ok(v >= last - 1e-12 && v >= 0 && v <= 1)
      last = v
    }
  }
  assert.ok(M.fillAt(0.8, 0) > M.fillAt(0.8, 1), 'the first line leads')
})

test('three beads bud off the wordmark and never wander away', () => {
  assert.ok(M.satellites(WM, 0.5).every((d) => d.w === 0), 'not before the letters have poured in')
  for (let t = 4; t < 200; t += 3.7) {
    const beads = M.satellites(WM, t)
    assert.equal(beads.length, 3)
    for (const d of beads) {
      assert.equal(d.w, 1)
      assert.ok(d.r > WM.cap * 0.03 && d.r < WM.cap * 0.08)
      assert.ok(d.x > WM.x0 - 0.3 * (WM.x1 - WM.x0) && d.x < WM.x1 + 0.3 * (WM.x1 - WM.x0))
      assert.ok(d.y > WM.base - WM.cap * 1.3 && d.y < WM.base + WM.cap * 0.5)
    }
  }
})

test('the intro: four drops fly into the wordmark and are swallowed', () => {
  const start = M.gather(WM, 0.01), end = M.gather(WM, 1.55)
  assert.equal(start.length, 4)
  const mid = WM.base - WM.cap / 2
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.hypot(start[i].x - 400, start[i].y - mid) > WM.cap * 2, 'they start well outside')
    assert.ok(end[i].x >= WM.x0 && end[i].x <= WM.x1 && near(end[i].y, mid, 1e-6), 'they end inside the letters')
    assert.ok(end[i].r < 1e-6, 'nothing is left of them')
  }
  assert.deepEqual(M.gather(WM, 1.7), [])
})

test('a drip hangs from real ink, falls onto the line below and the line ripples', () => {
  const R = WM.cap * 0.085
  for (let k = 0; k < 12; k++) {
    const x = M.dripSpot(WM, CLAIM, k)
    assert.ok(WM.spans.some(([a, b]) => x > a && x < b), `drip ${k} hangs from a letter`)
    assert.ok(x > CLAIM.x0 + R && x < CLAIM.x1 - R, `drip ${k} lands on the claim`)
  }
  assert.equal(M.dripSpot({ ...WM, spans: [[10, 14]] }, CLAIM, 0), null, 'no stroke wide enough: no drip')
  assert.equal(M.dripSpot({ ...WM, spans: [] }, null, 3), null)
  // off the claim's width there is still a drip (from any wide stroke)
  assert.notEqual(M.dripSpot(WM, { ...CLAIM, x0: 5000, x1: 5100 }, 0), null)

  assert.deepEqual(M.drip(WM, CLAIM, M.DRIP.first - 0.01), { drops: [], ripples: [] })
  const swell = M.drip(WM, CLAIM, M.DRIP.first + 0.6)
  assert.equal(swell.drops.length, 1)
  assert.ok(swell.drops[0].y < WM.base + R * 1.1 && swell.drops[0].r <= R)
  const landY = CLAIM.base - CLAIM.cap / 2
  let lastY = -Infinity, fell = false, landed = false
  for (let tau = M.DRIP.swell + 0.001; tau < M.DRIP.swell + 1.2; tau += 0.01) {
    const s = M.drip(WM, CLAIM, M.DRIP.first + tau)
    const lead = s.drops[0]
    if (lead) {
      assert.ok(lead.y >= lastY - 1e-9, 'it only falls')
      assert.ok(lead.y <= landY + 1e-6, 'never below the line it lands on')
      lastY = lead.y
      fell = true
    }
    if (s.ripples.some((r) => r.k === 1 && near(r.y, landY, 1e-6))) landed = true
  }
  assert.ok(fell && landed)
  // every period again, from another letter
  const a = M.dripSpot(WM, CLAIM, 0), b = M.dripSpot(WM, CLAIM, 1)
  assert.notEqual(a, b)
  const later = M.drip(WM, CLAIM, M.DRIP.first + M.DRIP.period * 3 + 0.6)
  assert.equal(later.drops.length, 1)
  // without a line below the drop thins out in the air and nothing answers
  const alone = M.drip(WM, null, M.DRIP.first + M.DRIP.swell + 0.5)
  assert.ok(alone.ripples.every((r) => r.k < 1))
})

test('the hero never asks the shader for more drops or ripples than it has room for', () => {
  assert.deepEqual(M.heroScene([], 5), { drops: [], ripples: [] })
  for (let t = 0; t < 60; t += 0.07) {
    const s = M.heroScene([WM, CLAIM], t)
    assert.ok(s.drops.length <= M.MAX_DROPS - 1, 'one slot is the pointer\'s bead')
    assert.ok(s.ripples.length <= M.MAX_RIPPLES - 3, 'three slots are for taps')
    for (const d of s.drops) assert.ok(Number.isFinite(d.x + d.y + d.r + d.w) && d.r > 0)
    for (const r of s.ripples) assert.ok(Number.isFinite(r.x + r.y + r.age + r.k) && r.age >= 0)
  }
})

test('the pointer\'s bead trails the cursor and never overshoots', () => {
  assert.equal(M.follow(10, 50, 0), 10)
  assert.equal(M.follow(10, 50, -1), 10)
  let p = 0
  for (let i = 0; i < 200; i++) {
    const n = M.follow(p, 100, 1 / 60)
    assert.ok(n > p && n <= 100)
    p = n
  }
  assert.ok(p > 99.9)
  assert.ok(M.follow(0, 100, 0.1, 20) > M.follow(0, 100, 0.1, 5))
})

// ─── the studio's cubes ─────────────────────────────────────────────

test('the cubes are dealt the same on every visit and keep out of the text\'s way', () => {
  const a = C.dealCubes(), b = C.dealCubes()
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, C.dealCubes(8))
  assert.equal(a.length, 26 + 13 + 5)
  for (const layer of [0, 1, 2]) assert.equal(a.filter((c) => c.layer === layer).length, [26, 13, 5][layer])
  const phone = C.dealCubes(7, [14, 8, 3])
  assert.equal(phone.length, 25)
  for (const c of [...a, ...phone]) {
    assert.ok([0, 1, 2].includes(c.kind))
    assert.ok(near(Math.hypot(...c.axis), 1, 1e-9))
    assert.ok(c.y >= 0 && c.y <= C.LAYERS[c.layer].loop)
    assert.ok(Math.abs(c.spin) >= 0.06 && Math.abs(c.spin) <= 0.26, 'slow')
    if (c.layer === 1) assert.ok(Math.abs(c.x) >= 0.3, 'sharp cubes stay off the middle column')
    if (c.layer === 2) {
      assert.ok(Math.abs(c.x) >= 0.72, 'big blurred ones stay at the sides')
      assert.notEqual(c.kind, 2, 'no dark blobs in the foreground')
    }
  }
  // both sides of the view, all three kinds
  assert.ok(a.some((c) => c.layer === 1 && c.x < 0) && a.some((c) => c.layer === 1 && c.x > 0))
  for (const kind of [0, 1, 2]) assert.ok(a.some((c) => c.kind === kind))
  // sizes grow towards the viewer
  const mean = (l) => { const s = a.filter((c) => c.layer === l); return s.reduce((n, c) => n + c.size, 0) / s.length }
  assert.ok(mean(0) < mean(1) && mean(1) < mean(2))
})

test('the generator is deterministic and stays in 0…1', () => {
  const r1 = C.rng(42), r2 = C.rng(42)
  for (let i = 0; i < 500; i++) {
    const v = r1()
    assert.equal(v, r2())
    assert.ok(v >= 0 && v < 1)
  }
  assert.notEqual(C.rng(1)(), C.rng(2)())
})

test('scrolling passes the cubes by, the near ones faster, and every layer loops', () => {
  const cubes = C.dealCubes()
  for (const c of cubes) {
    const L = C.LAYERS[c.layer]
    const p0 = C.cubePose(c, 3, 0.2), again = C.cubePose(c, 3, 0.2 + L.loop / L.parallax)
    assert.ok(near(p0.x, again.x, 1e-9) && near(p0.y, again.y, 1e-6), 'one loop later it is where it was')
    assert.ok(near(p0.angle, again.angle, 1e-12))
    // always within the loop: from half a view above the top edge downwards
    for (const scroll of [0, 0.37, 1.9, 7.3]) {
      const p = C.cubePose(c, 11, scroll)
      assert.ok(p.y <= 2 + 0.1 && p.y >= 2 - 2 * L.loop - 0.1)
      assert.ok(Number.isFinite(p.x + p.y + p.angle))
    }
  }
  // a small scroll moves a cube up the view (unless it wraps), by its layer's share of the page's speed
  const moved = (layer) => {
    const c = cubes.find((q) => q.layer === layer && q.y > 0.5 && q.y < C.LAYERS[layer].loop - 0.5)
    return C.cubePose(c, 0, 0.1).y - C.cubePose(c, 0, 0).y
  }
  assert.ok(moved(0) > 0 && moved(1) > moved(0) && moved(2) > moved(1))
  assert.ok(near(moved(1), 2 * 0.1 * C.LAYERS[1].parallax, 1e-9))
  // the pointer leans the view a little; near cubes answer more
  const lean = (layer) => { const c = cubes.find((q) => q.layer === layer); return Math.abs(C.cubePose(c, 0, 0, 1, 0).x - C.cubePose(c, 0, 0, 0, 0).x) }
  assert.ok(lean(2) > lean(0) && lean(2) < 0.1)
  // they turn with time, rise by themselves and tumble with the scroll
  assert.notEqual(C.cubePose(cubes[0], 1, 0).angle, C.cubePose(cubes[0], 2, 0).angle)
  const mid = cubes.find((q) => q.layer === 1 && q.y > 0.5 && q.y < C.LAYERS[1].loop - 0.5)
  const rose = C.cubePose(mid, 1 + 2 * Math.PI / mid.bobSpeed, 0).y - C.cubePose(mid, 1, 0).y
  assert.ok(near(rose, 2 * C.LAYERS[1].rise * 2 * Math.PI / mid.bobSpeed, 0.02))
  assert.notEqual(C.cubePose(cubes[0], 1, 0, 0, 0, 0.3).angle, C.cubePose(cubes[0], 1, 0).angle)
})

test('the cube mesh is closed, rounded and faces outwards', () => {
  const { vertices, indices } = C.roundedCube()
  assert.equal(vertices.length, 6 * 81 * 6)
  assert.equal(indices.length, 6 * 64 * 6)
  const count = vertices.length / 6
  for (let i = 0; i < count; i++) {
    const [x, y, z, nx, ny, nz] = vertices.subarray(i * 6, i * 6 + 6)
    assert.ok(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1 + 1e-6)
    assert.ok(near(Math.hypot(nx, ny, nz), 1, 1e-5))
    assert.ok(x * nx + y * ny + z * nz > 0, 'normals point away from the centre')
  }
  for (const i of indices) assert.ok(i < count)
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]].map((i) => vertices.subarray(i * 6, i * 6 + 3))
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
    assert.ok(n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] >= -1e-7, 'counter-clockwise seen from outside')
  }
  // rounded: the corner vertex is pulled in from (1, 1, 1)
  let far = 0
  for (let i = 0; i < count; i++) far = Math.max(far, Math.hypot(vertices[i * 6], vertices[i * 6 + 1], vertices[i * 6 + 2]))
  assert.ok(far < Math.sqrt(3) - 0.05)
})

test('rotation matrices are rotations', () => {
  const I = C.rotation([0, 0, 1], 0)
  assert.deepEqual(Array.from(I), [1, 0, 0, 0, 1, 0, 0, 0, 1])
  const axis = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)]
  const m = C.rotation(axis, 1.1)
  const col = (i) => [m[i * 3], m[i * 3 + 1], m[i * 3 + 2]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(near(dot(col(i), col(j)), i === j ? 1 : 0, 1e-6))
  // the axis itself does not move; a quarter turn about z sends x to y
  const moved = [0, 1, 2].map((r) => m[r] * axis[0] + m[3 + r] * axis[1] + m[6 + r] * axis[2])
  for (let i = 0; i < 3; i++) assert.ok(near(moved[i], axis[i], 1e-6))
  const q = C.rotation([0, 0, 1], Math.PI / 2)
  assert.ok(near(q[0], 0, 1e-6) && near(q[1], 1, 1e-6))
})

// ─── keeping pace on a slow device ──────────────────────────────────

test('a device that holds its frame rate keeps the full look', () => {
  const p = P.newPace()
  let t = 1000
  for (let i = 0; i < 5000; i++) { t += 16.7; assert.equal(P.paceStep(p, t), false) }
  assert.equal(p.level, 0)
  // 50 Hz and an occasional hiccup are fine too
  for (let i = 0; i < 3000; i++) { t += i % 40 === 0 ? 60 : 20; P.paceStep(p, t) }
  assert.equal(p.level, 0)
})

test('one that keeps missing frames steps down, level by level, and never back up', () => {
  const p = P.newPace()
  let t = 1000, drops = 0, firstDrop = 0
  for (let i = 0; i < 2000; i++) {
    t += 34
    if (P.paceStep(p, t)) { drops++; if (!firstDrop) firstDrop = i }
  }
  assert.equal(drops, P.PACE_LEVELS.length - 1)
  assert.equal(p.level, P.PACE_LEVELS.length - 1)
  assert.ok(firstDrop >= P.PACE_PATIENCE, 'not on the first slow frames')
  for (let i = 0; i < 3000; i++) { t += 16.7; assert.equal(P.paceStep(p, t), false) }
  assert.equal(p.level, P.PACE_LEVELS.length - 1)
})

test('a hidden tab or a long task says nothing about the GPU, and one frame counts once', () => {
  const p = P.newPace()
  let t = 500
  for (let i = 0; i < 400; i++) { t += i % 3 === 0 ? 4000 : 16.7; P.paceStep(p, t) }
  assert.equal(p.level, 0)
  // two loops fed by the same animation frame: the second call changes nothing
  const a = P.newPace(), b = P.newPace()
  let ta = 100
  for (let i = 0; i < 300; i++) {
    ta += 30
    P.paceStep(a, ta)
    P.paceStep(b, ta)
    assert.equal(P.paceStep(b, ta), false)
  }
  assert.deepEqual(a, b)
})

test('every level is lighter than the one before', () => {
  assert.ok(P.PACE_LEVELS.length >= 3)
  for (let i = 1; i < P.PACE_LEVELS.length; i++) {
    const a = P.PACE_LEVELS[i - 1], b = P.PACE_LEVELS[i]
    assert.ok(b.studioDpr <= a.studioDpr && b.studioEvery >= a.studioEvery && b.liquidDpr <= a.liquidDpr && b.liquidSamples <= a.liquidSamples)
    assert.ok(b.studioDpr < a.studioDpr || b.studioEvery > a.studioEvery || b.liquidDpr < a.liquidDpr || b.liquidSamples < a.liquidSamples)
  }
  for (const l of P.PACE_LEVELS) assert.ok([1, 4].includes(l.liquidSamples), 'the shader knows 1 and 4 samples')
  assert.equal(P.PACE_LEVELS[0].liquidSamples, 4)
})

// ─── the stylesheet ─────────────────────────────────────────────────

/** Top-level rules of a stylesheet as [selector, body], @media / @supports blocks flattened, keyframes apart. */
function rules(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const out = [], frames = []
  const walk = (s) => {
    let i = 0
    while (i < s.length) {
      const open = s.indexOf('{', i)
      if (open < 0) break
      const head = s.slice(i, open).trim()
      let depth = 1, j = open + 1
      while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++ }
      const body = s.slice(open + 1, j - 1)
      if (head.startsWith('@keyframes')) frames.push(head.replace('@keyframes', '').trim())
      else if (head.startsWith('@')) walk(body)
      else out.push([head, body])
      i = j
    }
  }
  walk(text)
  return { out, frames }
}

test('the liquid stylesheet never leaks: every selector is under .qz, every keyframe is ad-', () => {
  const { out, frames } = rules(css)
  assert.ok(out.length > 60)
  const ok = /^(\.qz[.\s>:[]|\.qnt-public\.qp-dark\.qz\.qzl|html\[data-qlq\] \.qz |\[data-motion="off"\] \.qz[.\s])/
  for (const [head] of out) {
    for (const sel of head.split(',').map((s) => s.trim())) assert.match(sel, ok, `selector "${sel}"`)
  }
  assert.ok(frames.length >= 3)
  for (const name of frames) assert.match(name, /^ad-qlq-/)
  for (const m of css.matchAll(/animation:\s*([a-z0-9-]+)/gi)) assert.match(m[1], /^(ad-|none$)/, `animation ${m[1]}`)
  // the look itself (studio, glass, hero) is only where .qzl is: the other pages that load qads.css keep theirs
  for (const [head] of out) {
    for (const sel of head.split(',').map((s) => s.trim())) {
      if (/\.qlq|data-liquid/.test(sel)) continue   // the stage + its CSS fallback work wherever a LiquidStage is
      assert.match(sel, /\.qz\.qzl/, `"${sel}" must be scoped to .qzl`)
    }
  }
})

test('colours are tokens: no hex, no literal rgb()', () => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(body, /#[0-9a-fA-F]{3,8}\b/)
  assert.doesNotMatch(body, /rgba?\(\s*\d/)
  assert.doesNotMatch(body, /\b(white|red|green|blue)\b\s*[,;)]/)
  for (const [name, text] of [...liquidFiles, ['QadsBackdrop.tsx', read('../app/qads/QadsBackdrop.tsx')], ['QadsGlassLight.tsx', read('../app/qads/QadsGlassLight.tsx')]]) {
    assert.doesNotMatch(text, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z_])/, `${name}: hex colour`)
    // (the glyph mask's two inks are channels of an offscreen canvas, never a colour on the page)
    const code = name === 'glyphs.ts' ? text.replace(/'rgb\(255,255,0\)' : 'rgb\(255,0,0\)'/, '') : text
    assert.doesNotMatch(code, /rgba?\(\s*\d/, `${name}: literal rgb()`)
  }
})

test('every token the look reads exists in both themes', () => {
  const defs = (name) => [...tokens.matchAll(new RegExp(`^\\s*${name}:`, 'gm'))].length
  const used = new Set()
  for (const text of [css, ...liquidFiles.map(([, t]) => t)]) {
    for (const m of text.matchAll(/--q-(merc|studio|lq)-[a-z0-9-]+/g)) used.add(m[0])
  }
  // the engine reads the mercury tokens by name from a list
  const engine = liquidFiles.find(([n]) => n === 'engine.ts')[1]
  const list = engine.match(/const TOKENS = \[([^\]]+)\]/)
  assert.ok(list, 'engine.ts lists its tokens')
  for (const k of list[1].match(/[a-z]+/g)) used.add(`--q-merc-${k}`)
  assert.ok(used.size >= 25, `found ${used.size}`)
  for (const name of used) {
    if (name.endsWith('-')) continue   // a prefix in a template string or a comment
    assert.equal(defs(name), 2, `${name} must be defined for dark and for light`)
  }
  // and nothing is defined that nobody reads
  for (const m of tokens.matchAll(/^\s*(--q-(?:merc|studio|lq)-[a-z0-9-]+):/gm)) assert.ok(used.has(m[1]), `${m[1]} is unused`)
})

test('with animations off nothing rises, runs, shines or leans', () => {
  const { out } = rules(css)
  const animated = out.filter(([, body]) => /animation:\s*ad-/.test(body)).map(([head]) => head)
  assert.ok(animated.length >= 5)
  const offRules = out.filter(([head, body]) => head.includes('[data-motion="off"]') && /animation:\s*none/.test(body)).flatMap(([head]) => head.split(',').map((s) => s.trim().replace('[data-motion="off"] ', '')))
  const reduce = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g) ?? []
  const reduceRules = reduce.flatMap((block) => rules(block).out).filter(([, body]) => /animation:\s*none/.test(body)).flatMap(([head]) => head.split(',').map((s) => s.trim()))
  // a rule that switches an animation off must be at least as specific as the one that starts it
  const weight = (sel) => (sel.match(/\.[a-z]|\[|:(?!:|not\()/gi) ?? []).length
  for (const head of animated) {
    for (const sel of head.split(',').map((s) => s.trim())) {
      const base = sel.replace(/\[data-mode="[a-z]+"\]/, '[data-mode]')
      const covers = (list, extra) => list.some((o) => (o === base || base.startsWith(o.replace(/::after$/, '')) || o === sel) && weight(o) + extra >= weight(sel))
      assert.ok(covers(offRules, 1), `motion off does not stop "${sel}"`)
      assert.ok(covers(reduceRules, 0), `reduced motion does not stop "${sel}"`)
    }
  }
  assert.match(css, /\[data-motion="off"\] \.qz\.qzl \.qx-card\[data-lit\] \{ transform: none; \}/)
  // both renderers and the light on the glass stand still too
  for (const name of ['engine.ts', 'studio.ts']) {
    const text = liquidFiles.find(([n]) => n === name)[1]
    assert.match(text, /prefers-reduced-motion: reduce/)
    assert.match(text, /dataset\.motion === 'off'/)
  }
  assert.match(read('../app/qads/QadsGlassLight.tsx'), /dataset\.motion === 'off' \|\| window\.matchMedia\(REDUCE\)\.matches/)
})

test('the headings stay real text, with a chrome fallback and a way out for every special case', () => {
  // real text in the DOM: the claim is the page's h1, the wordmark only repeats the product's name
  assert.match(client, /<h1 className="qz-h1" data-liquid>/)
  assert.match(client, /<p className="qz-word" data-liquid[^>]*aria-hidden="true">Qads<\/p>/)
  for (const [file, re] of [
    ['../app/qads/QadsShowcase.tsx', /<LiquidStage><h2 id="qx-gal-h" className="qx-gal-h" data-liquid>/],
    ['../app/qads/QadsCommunityWall.tsx', /<LiquidStage><h2 id="qz-wall-h" data-liquid>/],
    ['../app/qads/QadsResults.tsx', /<LiquidStage><h2 data-liquid>\{detail\.generation\.productName\}<\/h2><\/LiquidStage>/],
    ['../app/qads/QadsResults.tsx', /<LiquidStage><h2 data-liquid>Your ads<\/h2><\/LiquidStage>/],
  ]) assert.match(read(file), re)
  // the canvas is decoration
  assert.match(read('../app/qads/liquid/LiquidStage.tsx'), /<canvas ref=\{canvas\} className="qlq-c" aria-hidden="true" \/>/)
  assert.match(read('../app/qads/QadsBackdrop.tsx'), /className="qz-studio" aria-hidden="true"/)
  // no WebGL2: chrome as a gradient clipped to the letters; forced colours: plain system text
  assert.match(css, /\.qz \.qlq \[data-liquid\] \{[^}]*background-clip: text;/)
  assert.match(css, /@media \(forced-colors: active\) \{[^@]*CanvasText/)
  // the fallback is hidden only while liquid is really there, or promised — and only the wordmark
  // is promised: every other heading keeps its CSS text until its metal is drawn
  assert.match(css, /\.qz \.qlq\[data-liquid-on\] \[data-liquid\][^{]*html\[data-qlq\] \.qz \.qlq\[data-scene="hero"\] \[data-liquid\][^{]*\{ background-image: none; \}/)
  assert.doesNotMatch(css, /html\[data-qlq\] \.qz \.qlq \[data-liquid\]/)
  assert.match(read('../app/qads/liquid/LiquidStage.tsx'), /data-scene=\{scene\}/)
  // the promise is made before first paint, only where it can be kept, and withdraws itself
  assert.match(read('../app/qads/page.tsx'), /dangerouslySetInnerHTML=\{\{ __html: LIQUID_PROMISE_SCRIPT \}\}/)
  assert.match(LIQUID_PROMISE_SCRIPT, /WebGL2RenderingContext/)
  assert.match(LIQUID_PROMISE_SCRIPT, /prefers-reduced-motion: reduce/)
  assert.match(LIQUID_PROMISE_SCRIPT, /dataset\.motion!=='off'/)
  assert.match(LIQUID_PROMISE_SCRIPT, /setTimeout\(function\(\)\{if\(!document\.querySelector\('\[data-scene=hero\]\[data-liquid-on\]'\)\)delete d\.dataset\.qlq\},4000\)/)
  assert.doesNotThrow(() => new Function(LIQUID_PROMISE_SCRIPT))
  // less see-through where the system asks, solid where a browser cannot blur
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/)
  assert.match(css, /@supports not \(\(-webkit-backdrop-filter: blur\(1px\)\) or \(backdrop-filter: blur\(1px\)\)\)/)
})

test('changing the mode glides: the heading never blinks, the page never jumps', () => {
  // a heading whose words changed is drawn in the frame that rebuilt it (sizing a canvas empties it)
  const engine = liquidFiles.find(([n]) => n === 'engine.ts')[1]
  assert.match(engine, /requestAnimationFrame\(\(now\) => \{ this\.pending = 0; this\.build\(now\) \}\)/)
  const build = engine.slice(engine.indexOf('private build(now: number)'), engine.indexOf('/** A click or a tap on the liquid'))
  const call = 'this.frame(g, now, scrollingAt(now), true)'
  assert.ok(build.indexOf(call) > build.indexOf('this.ch ='), 'drawn (forced) once the new size is known')
  assert.ok(build.indexOf(call) < build.lastIndexOf('kick()'))
  // …and the frame sizes the canvas (which empties it) right before it draws into it
  const frame = engine.slice(engine.indexOf('  frame(g: GLState'), engine.indexOf('  dispose() {'))
  assert.ok(frame.indexOf('c.height = this.ch') > 0 && frame.indexOf('c.height = this.ch') < frame.indexOf('drawImage('))
  // the page plays the move back with transforms only, and not at all when motion is off
  assert.match(client, /if \(next !== mode && !still\) \{\s+glideFrom\.current = switchRef\.current\?\.getBoundingClientRect\(\)\.top \?\? null/)
  const moves = client.match(/\.animate\(\[[^\]]+\]/g) ?? []
  assert.equal(moves.length, 2)
  for (const m of moves) assert.match(m, /^\.animate\(\[\{ transform: `translate3d\(0, \$\{-?d\}px, 0\)` \}, \{ transform: 'translate3d\(0, 0, 0\)' \}\]$/, m)
  assert.match(client, /<main ref=\{mainRef\}/)
  assert.match(client, /<div ref=\{switchRef\} className="qt-switch three"/)
  // the fan fades on its way out: kept for as long as its CSS animation, out of the layout at once
  assert.match(client, /\{\(mode === 'ads' \|\| fanLeaving\) && <QadsHeroFan leaving=\{mode !== 'ads'\} \/>\}/)
  const ms = Number(client.match(/const FAN_LEAVE_MS = (\d+)/)[1])
  const leaving = rules(css).out.find(([head]) => head === '.qz.qzl .qx-fan.leaving')[1]
  assert.match(leaving, /position: absolute/)
  assert.match(leaving, /top: calc\(-1 \* \(var\(--lq-fan-h\) \+ var\(--lq-fan-lap\)\)\)/)
  assert.equal(Number(leaving.match(/animation: ad-qlq-fan-out \.(\d+)s/)[1]) * 10, ms)
  assert.match(css, /\.qz\.qzl \.qz-hero\.with-fan \.qz-word \{ margin-top: var\(--lq-fan-lap\); \}/)
  assert.match(css, /\.qz\.qzl \.qx-fan \{ width: 100%; height: var\(--lq-fan-h\);/)
  assert.match(read('../app/qads/QadsShowcase.tsx'), /on=\{!still && !leaving && shown && c\.media\.kind === 'video'\}/)
})

test('scrolling stays smooth: nothing redraws because the page scrolls', async () => {
  // owner 2026-12-07: „když scrolluju tak se to seká… nějaké vizualy nejsou načetle“
  const engine = liquidFiles.find(([n]) => n === 'engine.ts')[1]
  const studio = liquidFiles.find(([n]) => n === 'studio.ts')[1]
  const frame = engine.slice(engine.indexOf('  frame(g: GLState'), engine.indexOf('  dispose() {'))
  // a title is still metal: the settled surface, no lean with the scroll or the mouse, and it asks
  // for frames only while something moves on it (the hero, the mouse's bead, rings, new words)
  assert.match(engine, /const SETTLED_T = 40/)
  assert.match(frame, /const t = live \? this\.clock : SETTLED_T/)
  assert.match(frame, /gl\.uniform2f\(u\.uTilt, live \? pointer\.tx : 0, live \? pointer\.ty : 0\)/)
  assert.doesNotMatch(engine, /innerHeight\)? - 0\.5\) \* 0\.16|const lean = /)
  assert.match(frame, /const busy = \(\) => moving \|\| inside \|\| this\.pw > 0\.01 \|\| this\.made\.length > 0 \|\| !!this\.prev/)
  assert.match(frame, /if \(!busy\(\)\) return false/)
  assert.match(frame, /return busy\(\)\s*\}\s*$/)
  // the hero holds still while the page scrolls, on its own clock (no jump afterwards), ~30 fps on touch
  assert.match(frame, /if \(scrolling\) return true/)
  assert.match(frame, /if \(moving && !scrolling\) this\.clock \+= dt/)
  assert.match(frame, /if \(coarse && moving && now - this\.drewAt < TOUCH_GAP_MS\) return true/)
  // never blank: drawn ahead of the view, the CSS text gives way only once the metal is on the canvas,
  // and no heading waits for a share of itself (or an ancestor) before it shows
  assert.match(engine, /\{ rootMargin: AHEAD \}/)
  assert.ok(frame.indexOf('this.el.dataset.liquidOn = \'\'') > frame.indexOf('drawImage('))
  assert.doesNotMatch(engine, /intersectionRatio|liquid-hold|liquidOn = ''\s*\n\s*this\.dirty = true/)
  for (const f of ['../app/qads/QadsCommunityWall.tsx', '../app/qads/QadsShowcase.tsx', '../app/qads/QadsResults.tsx']) assert.doesNotMatch(read(f), /data-liquid-hold/, f)
  // far from the view a stage gives its canvas memory back (long pages hold many headings)
  assert.match(engine, /else this\.release\(\)/)
  // the studio is always alive (owner 2026-12-07: „pozadí je nehybné“) but cheap: ~30 fps on a
  // desktop, ~25 at pixel ratio 1 on touch, the scroll eased (never read from the layout), the
  // wordmark measured a few times a second, still only with animations off / reduced motion
  assert.match(studio, /if \(dirty \|\| \(!calm && now - drewAt >= gap\)\) draw\(now\)/)
  assert.match(studio, /const FRAME_MS = 30/)
  assert.match(studio, /const FRAME_MS_TOUCH = 40/)
  assert.match(studio, /coarse \? 1 : 2, window\.devicePixelRatio/)
  assert.match(studio, /sc \+ \(goal - sc\) \* ease\(/)
  assert.match(studio, /now - aimAt > AIM_MS/)
  assert.match(studio, /const still = \(\) => document\.documentElement\.dataset\.motion === 'off'/)
  // the light stands where the wordmark is at the top of the page: the same at any scroll
  assert.match(studio, /const y = r\.top \+ window\.scrollY \+ r\.height \/ 2/)
  // a phone's toolbar sliding away resizes nothing
  assert.match(css, /\.qz\.qzl \.qz-studio \{\s*position: fixed; top: 0; left: 0; width: 100%; height: 100vh; height: 100lvh;/)
  assert.doesNotMatch(css, /\.qz-studio \{\s*position: fixed; inset: 0/)
  // both loops share one notion of "the page is scrolling"
  for (const text of [engine, studio]) assert.match(text, /scrollingAt\(now\)/)
  const S = await import('../app/qads/liquid/scroll.ts')
  assert.equal(S.scrollingAt(performance.now()), false)
  const real = globalThis.window
  globalThis.window = new EventTarget()
  try {
    S.watchScroll()
    window.dispatchEvent(new Event('scroll'))
    const at = performance.now()
    assert.equal(S.scrollingAt(at), true)
    assert.equal(S.scrollingAt(at + S.SCROLL_IDLE_MS + 1), false)
  } finally {
    globalThis.window = real
  }
})

test('on a phone the page never slides sideways and the glass stays light', () => {
  // nothing widens the page, a double tap never zooms it
  assert.match(css, /\.qz\.qzl \{ overflow-x: clip; touch-action: manipulation; \}/)
  // iOS zooms into a text field under 16 px on focus, and a zoomed page slides from side to side
  assert.match(read('../app/qads/qads.css'), /@media \(pointer: coarse\) \{ \.qz \.qt-input \{ font-size: 16px; \} \}/)
  assert.match(read('../app/qads/qads-panels.css'), /@media \(pointer: coarse\) \{ \.qz \.qk-input, \.qz \.qv-text, \.qz \.qn-terms input \{ font-size: 16px; \} \}/)
  // only the big panes blur on touch; the many small ones are denser glass, after the rules they override
  const at = css.indexOf('@media (pointer: coarse) {\n  .qz.qzl .qx-body')
  assert.ok(at > css.indexOf('.qz.qzl .qx-filters button { background'), 'overrides come after the rules they override')
  assert.match(css.slice(at), /^@media \(pointer: coarse\) \{\n  \.qz\.qzl \.qx-body, \.qz\.qzl \.qr-body, \.qz\.qzl \.qx-filters button, \.qz\.qzl \.qx-kind \{ -webkit-backdrop-filter: none; backdrop-filter: none; \}/)
  // a style card fades in from its first pixel on screen, never a blank space while scrolling
  assert.match(read('../app/qads/QadsShowcase.tsx'), /if \(e\.isIntersecting\) e\.target\.classList\.add\('in'\)[\s\S]*\{ threshold: \[0, 0\.35\] \}/)
  // the fan's videos stop once it is scrolled away
  assert.match(read('../app/qads/QadsShowcase.tsx'), /new IntersectionObserver\(\(\[e\]\) => setShown\(e\.isIntersecting\)\)/)
})

test('WebGL is asked for in one place, which refuses software renderers', () => {
  const gl = liquidFiles.find(([n]) => n === 'gl.ts')[1]
  assert.match(gl, /failIfMajorPerformanceCaveat: !liquidForced\(\)/)
  for (const [name, text] of liquidFiles) {
    if (name === 'gl.ts') continue
    assert.doesNotMatch(text, /getContext\(\s*['"]webgl/, `${name} must go through liquidContext()`)
  }
  for (const name of ['engine.ts', 'studio.ts']) {
    const text = liquidFiles.find(([n]) => n === name)[1]
    assert.match(text, /liquidContext\(/)
    assert.match(text, /webglcontextlost/)
    assert.match(text, /webglcontextrestored/)
    assert.match(text, /paceStep\(pagePace, now\)/)
  }
})

test('/qads and its sister pages wear the look, and nothing in it names a supplier', () => {
  assert.match(client, /className="qnt-public qp-dark qz qzl"/)
  assert.match(read('../app/qads/QadsKit.tsx'), /className="qz qzl qy-layer"/)
  // since 2026-12-07 (owner: „předělat celý quante a assetra“) /qscan, /qgent and /start too
  for (const [file, cls] of [['../app/qscan/QscanClient.tsx', 'qs'], ['../app/qgent/QgentSwarmClient.tsx', 'qs qg'], ['../app/start/StartClient.tsx', 'qo']]) {
    const text = read(file)
    assert.match(text, new RegExp('qnt-public qp-dark qz qzl ' + cls), file)
    assert.match(text, /qads-liquid\.css/, file)
    assert.match(text, /<QadsBackdrop \/>/, file)
    assert.match(text, /data-liquid=""/, file)
  }
  for (const [name, text] of [...liquidFiles, ['qads-liquid.css', css], ['QadsBackdrop.tsx', read('../app/qads/QadsBackdrop.tsx')], ['QadsGlassLight.tsx', read('../app/qads/QadsGlassLight.tsx')]]) {
    assert.doesNotMatch(text, /eleven|seedance|\bwan\b|kling|runway/i, `${name}`)
  }
})
