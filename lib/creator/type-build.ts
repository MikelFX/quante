// Content Creator — a customer's own typeface. A few settings (thickness, width, contrast, slant,
// corners, ends …) shape the whole alphabet of type-letters.ts, and any letter can be drawn over by hand:
// what is kept is the line of the pen, so the settings work on drawn letters too. buildType() makes the
// outlines, typeFile() a real TrueType file of them — the same kind of file a customer could upload, so
// everything else (preview, finished videos, the shop) treats it as any other font. Pure.
import { BUILT, CAPITALS, FIGURES, MARKS, SIGNS, SMALL } from './type-letters.ts'
import { KAPPA, extent, outlineOf, sample, type Dot, type Nd, type Pen } from './outline.ts'

export const TYPE_ENDS = ['flat', 'round', 'brush'] as const
export interface TypeShape {
  weight: number; width: number; contrast: number; nib: number; slant: number; square: number; small: number
  ends: (typeof TYPE_ENDS)[number]; serif: number; wobble: number; space: number
}
/** One line of a letter: its points in units of the typeface (y up, 0 = the baseline, 700 = a capital). */
export interface TypeLine { n: Nd[]; z: boolean; /** Its thickness against the rest in %. */ k?: number }
export interface TypeDot { x: number; y: number }
export interface OwnLetter { lines: TypeLine[]; dots?: TypeDot[] }
export interface TypePlan { v: 1; name: string; shape: TypeShape; own: Record<string, OwnLetter> }

export const CAP = 700
export const ASC = 760
export const DESC = -210
export const UPM = 1000
export const LIMITS: Record<Exclude<keyof TypeShape, 'ends'>, [number, number, number]> = {
  weight: [16, 230, 86], width: [55, 170, 100], contrast: [0, 92, 0], nib: [0, 60, 0], slant: [-12, 28, 0], square: [0, 100, 0], small: [360, 620, 500], serif: [0, 100, 0], wobble: [0, 100, 0], space: [-40, 140, 0],
}
export const PLAIN: TypeShape = { weight: 86, width: 100, contrast: 0, nib: 0, slant: 0, square: 0, small: 500, ends: 'flat', serif: 0, wobble: 0, space: 0 }
/** Where to begin: a handful of characters, all made of the same letters. */
export const TYPE_STARTS: { id: string; shape: TypeShape }[] = [
  { id: 'modern', shape: PLAIN },
  { id: 'soft', shape: { ...PLAIN, weight: 116, ends: 'round', small: 520 } },
  { id: 'heavy', shape: { ...PLAIN, weight: 196, width: 108, small: 540, space: -10, contrast: 18 } },
  { id: 'narrow', shape: { ...PLAIN, weight: 110, width: 64, square: 55, small: 570, space: -8 } },
  { id: 'elegant', shape: { ...PLAIN, weight: 96, contrast: 84, serif: 42, small: 455, space: 6 } },
  { id: 'slab', shape: { ...PLAIN, weight: 104, contrast: 14, serif: 74, small: 510 } },
  { id: 'block', shape: { ...PLAIN, weight: 128, square: 100, width: 94, small: 540 } },
  { id: 'pen', shape: { ...PLAIN, weight: 92, contrast: 72, nib: 34, slant: 10, small: 450, ends: 'flat' } },
  { id: 'hand', shape: { ...PLAIN, weight: 62, width: 90, ends: 'round', wobble: 46, slant: 5, small: 470 } },
  { id: 'brush', shape: { ...PLAIN, weight: 120, width: 84, ends: 'brush', wobble: 34, slant: 11, contrast: 36, nib: 22, small: 480 } },
  { id: 'thin', shape: { ...PLAIN, weight: 26, width: 112, space: 34 } },
]

const SMALL_LIKE = /[a-zß-öø-ÿıȷčďěĺľńňŕřśšťůűőźżžćąęėłş]/
export const isSmall = (ch: string) => SMALL_LIKE.test(ch)
const num = (v: unknown, [lo, hi, def]: [number, number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 10) / 10 : def)
export const OWN_LINES = 24
export const OWN_POINTS = 240

/** Cleans a typeface from the browser or the database. */
export function normalizeType(raw: unknown): TypePlan {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const s = (r.shape && typeof r.shape === 'object' ? r.shape : {}) as Record<string, unknown>
  const shape = { ...PLAIN, ...Object.fromEntries((Object.keys(LIMITS) as (keyof typeof LIMITS)[]).map((k) => [k, num(s[k], LIMITS[k])])), ends: TYPE_ENDS.find((e) => e === s.ends) ?? 'flat' } as TypeShape
  const own: TypePlan['own'] = {}
  for (const [ch, v] of Object.entries((r.own && typeof r.own === 'object' ? r.own : {}) as Record<string, unknown>).slice(0, 220)) {
    if ([...ch].length !== 1 || !v || typeof v !== 'object') continue
    const lines = ((v as OwnLetter).lines ?? []) as unknown
    let points = 0
    const clean: TypeLine[] = (Array.isArray(lines) ? lines : []).slice(0, OWN_LINES).flatMap((l: Partial<TypeLine>) => {
      const n = (Array.isArray(l?.n) ? l.n : []).filter((p) => Array.isArray(p) && p.length === 6 && p.every((x) => Number.isFinite(x) && Math.abs(x) < 4000)).map((p) => p.map((x) => Math.round(x)) as Nd)
      points += n.length
      return n.length && points <= OWN_POINTS ? [{ n, z: l.z === true && n.length > 2, ...(l.k && l.k !== 100 ? { k: num(l.k, [20, 300, 100]) } : {}) }] : []
    })
    const dots = (Array.isArray((v as OwnLetter).dots) ? ((v as OwnLetter).dots as TypeDot[]) : []).filter((d) => Number.isFinite(d?.x) && Number.isFinite(d?.y)).slice(0, 6).map((d) => ({ x: Math.round(d.x), y: Math.round(d.y) }))
    if (clean.length || dots.length) own[ch] = { lines: clean, ...(dots.length ? { dots } : {}) }
  }
  const name = typeof r.name === 'string' ? r.name.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40) : ''
  return { v: 1, name: name || 'Moje písmo', shape, own }
}

// ─── The line of the pen ─────────────────────────────────────────────────────────────────────────
interface Skeleton { lines: TypeLine[]; dots: TypeDot[]; w: number }
const letterOf = (ch: string) => CAPITALS[ch] ?? SMALL[ch] ?? FIGURES[ch] ?? SIGNS[ch]
/** Half of the thickness of upright and of level lines. */
const halves = (s: TypeShape) => ({ v: s.weight / 2, h: Math.max(6, (s.weight / 2) * (1 - (s.contrast / 100) * (s.nib > 20 ? 0.5 : 1)) * (s.weight > 130 ? 1 - (s.weight - 130) / 600 : 1)) })

function parse(d: string, X: (x: number) => number, Y: (y: number) => number, k: number): Omit<Skeleton, 'w'> {
  const lines: TypeLine[] = []
  const dots: TypeDot[] = []
  let cur: TypeLine | null = null
  for (const [, c, args] of d.matchAll(/([MLUVCZD])([^MLUVCZD]*)/g)) {
    const a = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    if (c === 'D') { dots.push({ x: X(a[0]), y: Y(a[1]) }); continue }
    if (c === 'M') { cur = { n: [[X(a[0]), Y(a[1]), 0, 0, 0, 0]], z: false }; lines.push(cur); continue }
    if (!cur) continue
    const p = cur.n[cur.n.length - 1]
    if (c === 'Z') {
      const f = cur.n[0]
      // The last point lies on the first one: they are one point with both handles.
      if (cur.n.length > 1 && Math.hypot(f[0] - p[0], f[1] - p[1]) < 0.5) { cur.n.pop(); f[2] = p[2]; f[3] = p[3] }
      cur.z = true
      continue
    }
    const e = a.slice(-2)
    const [x, y] = [X(e[0]), Y(e[1])]
    if (c === 'L') cur.n.push([x, y, 0, 0, 0, 0])
    else if (c === 'U') { p[4] = (x - p[0]) * k; cur.n.push([x, y, 0, -(y - p[1]) * k, 0, 0]) }
    else if (c === 'V') { p[5] = (y - p[1]) * k; cur.n.push([x, y, -(x - p[0]) * k, 0, 0, 0]) }
    else { p[4] = X(a[0]) - p[0]; p[5] = Y(a[1]) - p[1]; cur.n.push([x, y, X(a[2]) - x, Y(a[3]) - y, 0, 0]) }
  }
  return { lines, dots }
}

/** A letter's line before slant and unevenness: what the letter editor shows and what a drawn one replaces. */
export function skeletonOf(ch: string, s: TypeShape): Skeleton {
  const l = letterOf(ch)
  if (!l) return { lines: [], dots: [], w: 0 }
  const { v, h } = halves(s)
  const low = !!SMALL[ch]
  const top = low ? s.small : CAP
  const W = l[0] ? Math.max(2 * v + 24, (l[0] * s.width) / 100 + (s.weight - PLAIN.weight) * (l[0] > 700 ? 0.9 : 0.55)) : 2 * v
  // The pen's middle keeps half a thickness away from the lines the letters stand between.
  const X = (x: number) => (l[0] ? v + x * (W - 2 * v) : v + x * CAP)
  const Y = (y: number) => {
    if (y > 1 && low) return s.small - h + ((y - 1) / 0.45) * (ASC - s.small)
    if (y < -0.2 && low) return h + (y / 0.45) * -DESC
    return h + y * (top - 2 * h)
  }
  return { ...parse(l[1], X, Y, KAPPA + (s.square / 100) * 0.4), w: W }
}

const noise = (seed: number) => { let a = seed * 2654435761; return () => { a = (a ^ (a << 13)) >>> 0; a = (a ^ (a >>> 17)) >>> 0; a = (a ^ (a << 5)) >>> 0; return a / 2147483648 - 1 } }

// ─── Outlines ────────────────────────────────────────────────────────────────────────────────────
export interface Glyph { ch: string; contours: Dot[][]; adv: number }

function drawn(sk: Pick<Skeleton, 'lines' | 'dots'>, s: TypeShape, seed: number, k = 1, low = false, sign = false): Dot[][] {
  const { v, h } = halves(s)
  const lean = Math.tan((s.slant * Math.PI) / 180)
  const rnd = noise(seed + 7)
  const wob = s.wobble * 0.22
  const nib = (s.nib * Math.PI) / 180
  const thin = h / v
  const out: Dot[][] = []
  const all = sk.lines.map((l) => l.n)
  const levels = [0, CAP, s.small, ASC, DESC]
  for (const l of sk.lines) {
    const n = l.n.map(([x, y, ix, iy, ox, oy]) => { const [dx, dy] = wob ? [rnd() * wob, rnd() * wob * 0.7] : [0, 0]; return [x + dx + (y + dy) * lean, y + dy, ix + iy * lean, iy, ox + oy * lean, oy] as Nd })
    const own = ((l.k ?? 100) / 100) * k * (1 + (wob ? rnd() * s.wobble * 0.0016 : 0))
    const lower = lean ? Math.cos(Math.atan(lean)) : 1
    const pen: Pen = {
      ends: s.ends === 'flat' ? 'flat' : 'round', levels: s.ends === 'flat' ? levels : undefined, upright: sign ? 0.97 : undefined, sharp: s.ends === 'flat',
      half: (dir, at) => {
        const d = dir - nib
        const base = v * Math.hypot(Math.sin(d), Math.cos(d) * thin) * lower
        return Math.max(3, base * own * (s.ends === 'brush' && !l.z ? 0.34 + 0.66 * Math.sin(Math.PI * Math.min(1, Math.max(0, 0.12 + at * 0.8))) ** 0.7 : 1))
      },
    }
    out.push(...outlineOf(sample(n, l.z, 26), l.z, pen))
    if (s.serif > 0 && !sign && !l.z && n.length > 1) {
      // Feet on upright lines that end on one of the levels and touch nothing else there.
      for (const [e, q] of [[0, 1], [n.length - 1, n.length - 2]] as const) {
        const [a, b] = [l.n[e], l.n[q]]
        const level = levels.filter((y) => Math.abs(y - a[1]) < h + 2).sort((x, y) => Math.abs(x - a[1]) - Math.abs(y - a[1]))[0]
        if (level === undefined || Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) * 1.2 || a[2] || a[4]) continue
        if (all.some((o) => o !== l.n && [o[0], o[o.length - 1]].some((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < v + 4))) continue
        const half = Math.max(7, h * 0.72) * k
        const reach = v + 18 + s.serif * 1.1
        const y = level <= 0 ? level + half : level - half
        // A small upright letter has its foot at the top on the left only (n, l, d).
        const right = low && level > 0 && Math.abs(b[0] - a[0]) < 4 ? v : reach
        out.push(...outlineOf([{ x: a[0] - reach + y * lean, y, c: true }, { x: a[0] + right + y * lean, y, c: true }], false, { ends: s.ends === 'flat' ? 'flat' : 'round', half: () => half }))
      }
    }
  }
  const r = Math.max(8, v * 1.16) * k
  for (const d of sk.dots) {
    const [x, y] = [d.x + d.y * lean, d.y]
    if (s.ends === 'flat' && s.square > 45) out.push([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]].map(([a, b]) => ({ x: a, y: b, c: true })))
    else out.push(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 2 * Math.PI; return { x: x + Math.cos(a) * r * 1.03, y: y + Math.sin(a) * r * 1.03 } }))
  }
  return out
}

/** How much white a letter shows on its left and right, looked at height by height. */
function sides(c: Dot[][], y0: number, y1: number, lean: number): { l: number; r: number; x0: number; x1: number } | null {
  let [x0, x1] = [Infinity, -Infinity]
  for (const p of c) for (const d of p) { x0 = Math.min(x0, d.x - d.y * lean); x1 = Math.max(x1, d.x - d.y * lean) }
  if (!(x1 > x0)) return null
  const N = 11
  let [l, r] = [0, 0]
  for (let i = 0; i < N; i++) {
    const y = y0 + ((i + 0.5) / N) * (y1 - y0)
    let [a, b] = [Infinity, -Infinity]
    for (const p of c) for (let j = 0; j < p.length; j++) { const [q, z] = [p[j], p[(j + 1) % p.length]]; if (q.y > y !== z.y > y) { const x = q.x + ((y - q.y) / (z.y - q.y)) * (z.x - q.x) - y * lean; a = Math.min(a, x); b = Math.max(b, x) } }
    l += Math.min(130, a === Infinity ? 130 : a - x0) / N
    r += Math.min(130, b === -Infinity ? 130 : x1 - b) / N
  }
  return { l, r, x0, x1 }
}

const seedOf = (ch: string) => (ch.codePointAt(0) as number) * 31
const has = (p: TypePlan, ch: string) => !!p.own[ch] || !!letterOf(ch)

export function glyphOf(p: TypePlan, ch: string): Glyph | null {
  const s = p.shape
  if (ch === ' ' || ch === '\u00a0') return { ch, contours: [], adv: Math.round(230 * (0.6 + s.width / 250) + s.space) }
  const built = !p.own[ch] && BUILT[ch]
  const baseCh = built ? built[0] : ch
  const own = p.own[baseCh] ?? (baseCh === 'ı' && p.own.i ? { lines: p.own.i.lines } : baseCh === 'ȷ' && p.own.j ? { lines: p.own.j.lines } : undefined)
  if (!own && !letterOf(baseCh)) return null
  const sk = own ? { lines: own.lines, dots: own.dots ?? [] } : skeletonOf(baseCh, s)
  const signs = !!SIGNS[baseCh]
  const contours = drawn(sk, s, seedOf(baseCh), 1, isSmall(baseCh), signs)
  const lean = Math.tan((s.slant * Math.PI) / 180)
  const low = isSmall(baseCh)
  const tall = 'bdfhkltß'.includes(baseCh)
  const sd = sides(contours, 20, (low ? s.small : CAP) - 20, lean)
  if (!sd) return null
  const target = 84 - s.weight * 0.12 + s.space / 2
  const bearing = (white: number) => Math.max(-30, (/[.,:;!'"’‘‚“”„|…·]/.test(baseCh) ? target * 0.72 : target) - Math.min(white, 120) * 0.62)
  if (built) {
    const mark = built[1]
    const { v, h } = halves(s)
    const e = extent(sk.lines.map((l) => ({ nodes: l.n, closed: l.z }))) ?? { x: 0, y: 0, w: 0, h: 0 }
    const mid = e.x + e.w / 2
    const stem = baseCh === 't' ? e.x + e.w * 0.36 : baseCh === 'L' ? e.x + e.w * 0.5 : e.x + e.w
    const size = 74 + s.weight * 0.34
    const top = low ? (tall ? ASC : s.small) : CAP
    const kk = mark === 'dots' || mark === 'dot' ? 0.82 : Math.max(0.55, 0.86 - s.weight / 700)
    const y0 = top + 34 + v * kk * 0.85
    const X = (cx: number) => (x: number) => cx + x * size * (0.75 + s.width / 400)
    if (MARKS[mark]) {
      const hh = Math.min(128, 92 + s.weight * 0.16)
      contours.push(...drawn(parse(MARKS[mark], X(mid), (y) => y0 + y * hh, KAPPA), s, seedOf(ch), kk, false, true))
    } else if (mark === 'tick') contours.push(...drawn({ lines: [{ n: [[stem + v * 1.8 + 40, (low ? ASC : CAP) - h, 0, 0, 0, 0], [stem + v * 1.8 + 16, (low ? ASC : CAP) - h - 130, 0, 0, 0, 0]], z: false }], dots: [] }, { ...s, serif: 0 }, seedOf(ch), 0.82))
    else if (mark === 'slash') contours.push(...drawn({ lines: [{ n: [[e.x - 70, 330, 0, 0, 0, 0], [e.x + 90, 440, 0, 0, 0, 0]], z: false }], dots: [] }, { ...s, serif: 0 }, seedOf(ch), 0.8))
    else {
      const x = mark === 'tail' ? e.x + e.w * 0.52 : e.x + e.w - v * 0.4
      const lines = mark === 'tail' ? 'M0 0C.5 -.5 .7 -.62 .55 -.95C.4 -1.3 0 -1.35 -.45 -1.2' : 'M0 0C-.45 -.5 -.6 -1.2 .35 -1.2'
      contours.push(...drawn(parse(lines, (q) => x + q * 90, (q) => h + q * 130, KAPPA), { ...s, serif: 0 }, seedOf(ch), 0.6))
    }
  }
  const dx = Math.round(bearing(sd.l) - sd.x0)
  let right = sd.x1
  if (built && (built[1] === 'tick' || built[1] === 'slash')) for (const c of contours) for (const d of c) right = Math.max(right, d.x - d.y * lean - 16)
  return { ch, contours: contours.map((c) => c.map((d) => ({ ...d, x: d.x + dx }))), adv: Math.max(40, Math.round(right + dx + bearing(sd.r))) }
}

/** Every character the typeface has. */
export function typeChars(p: TypePlan): string[] {
  const list = new Set([' ', '\u00a0', ...Object.keys(CAPITALS), ...Object.keys(SMALL), ...Object.keys(FIGURES), ...Object.keys(SIGNS), ...Object.keys(p.own), ...Object.entries(BUILT).filter(([, [b]]) => has(p, b)).map(([c]) => c)])
  return [...list].sort((a, b) => (a.codePointAt(0) as number) - (b.codePointAt(0) as number))
}
export const buildType = (p: TypePlan): Glyph[] => typeChars(p).map((c) => glyphOf(p, c)).filter((g): g is Glyph => !!g)

// ─── The file ────────────────────────────────────────────────────────────────────────────────────
class Bytes {
  a: number[] = []
  u8(...v: number[]) { for (const x of v) this.a.push(x & 255); return this }
  u16(...v: number[]) { for (const x of v) this.a.push((x >> 8) & 255, x & 255); return this }
  u32(...v: number[]) { for (const x of v) this.a.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return this }
  pad(n = 4) { while (this.a.length % n) this.a.push(0); return this }
}

function glyphBytes(g: Glyph): { data: number[]; box: [number, number, number, number]; points: number; contours: number } {
  const contours = g.contours.map((c) => {
    const pts = c.map((d) => ({ x: Math.round(d.x), y: Math.round(d.y), on: !!d.c }))
    return pts.filter((q, i) => { const n = pts[(i + 1) % pts.length]; return q.x !== n.x || q.y !== n.y || (q.on && !n.on) })
  }).filter((c) => c.length > 2)
  if (!contours.length) return { data: [], box: [0, 0, 0, 0], points: 0, contours: 0 }
  const all = contours.flat()
  const box: [number, number, number, number] = [Math.min(...all.map((q) => q.x)), Math.min(...all.map((q) => q.y)), Math.max(...all.map((q) => q.x)), Math.max(...all.map((q) => q.y))]
  const b = new Bytes().u16(contours.length, ...box)
  let end = -1
  for (const c of contours) b.u16((end += c.length))
  b.u16(0)
  const flags: number[] = []; const xs = new Bytes(); const ys = new Bytes()
  let [px, py] = [0, 0]
  all.forEach((q, i) => {
    // 0x40 on the first point: the lines of a letter overlap and are filled as one area.
    let f = (q.on ? 1 : 0) | (i === 0 ? 0x40 : 0)
    const [dx, dy] = [q.x - px, q.y - py]
    if (dx === 0) f |= 0x10; else if (Math.abs(dx) < 256) { f |= 2 | (dx > 0 ? 0x10 : 0); xs.u8(Math.abs(dx)) } else xs.u16(dx)
    if (dy === 0) f |= 0x20; else if (Math.abs(dy) < 256) { f |= 4 | (dy > 0 ? 0x20 : 0); ys.u8(Math.abs(dy)) } else ys.u16(dy)
    flags.push(f)
    px = q.x; py = q.y
  })
  b.u8(...flags)
  for (const x of xs.a) b.a.push(x)
  for (const y of ys.a) b.a.push(y)
  return { data: b.pad().a, box, points: all.length, contours: contours.length }
}

/** The typeface as a TrueType file. */
export function typeFile(p: TypePlan): Uint8Array {
  const glyphs = buildType(p)
  // Glyph 0 = what is shown for a missing character: an empty box.
  const missing: Glyph = { ch: '', adv: 500, contours: [[[60, 0], [440, 0], [440, 700], [60, 700]], [[110, 50], [110, 650], [390, 650], [390, 50]]].map((c) => c.map(([x, y]) => ({ x, y, c: true }))) }
  const list = [missing, ...glyphs]
  const made = list.map(glyphBytes)
  const loca = new Bytes(); const glyf: number[] = []; const hmtx = new Bytes()
  made.forEach((m, i) => { loca.u32(glyf.length); for (const x of m.data) glyf.push(x); hmtx.u16(list[i].adv, m.box[0]) })
  loca.u32(glyf.length)
  const some = made.filter((m) => m.points)
  const box = [Math.min(...some.map((m) => m.box[0])), Math.min(...some.map((m) => m.box[1])), Math.max(...some.map((m) => m.box[2])), Math.max(...some.map((m) => m.box[3]))]
  const asc = Math.max(960, box[3] + 10)
  const desc = Math.max(240, -box[1] + 10)

  // cmap format 4: one segment per run of neighbouring characters.
  const runs: { a: number; b: number; g: number }[] = []
  glyphs.forEach((g, i) => { const c = g.ch.codePointAt(0) as number; const r = runs[runs.length - 1]; if (r && r.b === c - 1) r.b = c; else runs.push({ a: c, b: c, g: i + 1 }) })
  const seg = [...runs, { a: 0xffff, b: 0xffff, g: 0 }]
  const pow = 2 ** Math.floor(Math.log2(seg.length))
  const sub = new Bytes().u16(4, 16 + seg.length * 8, 0, seg.length * 2, pow * 2, Math.log2(pow), (seg.length - pow) * 2, ...seg.map((r) => r.b), 0, ...seg.map((r) => r.a), ...seg.map((r) => (r.g ? (r.g - r.a) & 0xffff : 1)), ...seg.map(() => 0))
  const cmap = new Bytes().u16(0, 2, 0, 3).u32(20).u16(3, 1).u32(20)
  cmap.a.push(...sub.a)

  const name = new Bytes()
  const plain = p.name.normalize('NFD').replace(/[^A-Za-z0-9]/g, '') || 'Font'
  const strings = [[1, p.name], [2, 'Regular'], [3, `${plain}-1`], [4, p.name], [5, 'Version 1.0'], [6, `${plain}-Regular`]] as const
  const text = new Bytes()
  name.u16(0, strings.length, 6 + strings.length * 12)
  for (const [id, s] of strings) { const at = text.a.length; for (const c of s) text.u16(c.charCodeAt(0)); name.u16(3, 1, 0x409, id, text.a.length - at, at) }
  name.a.push(...text.a)

  const wide = list.reduce((a, g) => Math.max(a, g.adv), 0)
  const slant = Math.round(-p.shape.slant * 65536)
  const cls = Math.min(900, Math.max(100, Math.round(p.shape.weight / 26) * 100))
  const tables: Record<string, Bytes> = {
    'OS/2': new Bytes().u16(4, Math.round(list.reduce((a, g) => a + g.adv, 0) / list.length), cls, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 280, 0).u8(...new Array(10).fill(0)).u32(1 | (1 << 2), 0, 0, 0).u8(32, 32, 32, 32).u16(p.shape.slant > 2 ? 1 : 64, 0x20, 0xffff, asc, -desc, 0, asc, desc).u32(3, 0).u16(p.shape.small, CAP, 0, 32, 1),
    cmap, glyf: Object.assign(new Bytes(), { a: glyf }),
    head: new Bytes().u16(1, 0).u32(0x10000, 0, 0x5f0f3cf5).u16(0x000b, UPM).u32(0, 0xe0000000, 0, 0xe0000000).u16(...box, p.shape.slant > 2 ? 2 : 0, 8, 2, 1, 0),
    hhea: new Bytes().u16(1, 0, asc, -desc, 0, wide, box[0], 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, list.length), hmtx, loca,
    maxp: new Bytes().u16(1, 0, list.length, Math.max(...made.map((m) => m.points)), Math.max(...made.map((m) => m.contours)), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0), name,
    post: new Bytes().u32(0x30000, slant).u16(-100, 50).u32(0, 0, 0, 0, 0),
  }
  const names = Object.keys(tables).sort()
  const n = names.length
  const sp = 2 ** Math.floor(Math.log2(n))
  const head = new Bytes().u32(0x10000).u16(n, sp * 16, Math.log2(sp), (n - sp) * 16)
  let off = 12 + n * 16
  const sum = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i += 4) s = (s + (((a[i] << 24) | ((a[i + 1] ?? 0) << 16) | ((a[i + 2] ?? 0) << 8) | (a[i + 3] ?? 0)) >>> 0)) >>> 0; return s }
  const at: Record<string, number> = {}
  for (const t of names) { const b = tables[t]; const l = b.a.length; b.pad(); at[t] = off; head.u8(...[...t].map((c) => c.charCodeAt(0))).u32(sum(b.a), off, l); off += b.a.length }
  const out = new Uint8Array(off)
  out.set(head.a, 0)
  for (const t of names) out.set(tables[t].a, at[t])
  new DataView(out.buffer).setUint32(at.head + 8, (0xb1b0afba - sum(out)) >>> 0)
  return out
}
