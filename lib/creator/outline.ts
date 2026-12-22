// Content Creator — the geometry under the drawing studio: curves with handles, hand-drawn lines turned
// into clean curves, and lines given a thickness. Pure numbers, no colours, no DOM. Drawings (art.ts)
// and own typefaces (type-build.ts) are both built on it.

/** A point of a curve: x, y, then its two handles relative to it (in, out); 0 0 = no handle (a corner). */
export type Nd = [x: number, y: number, ix: number, iy: number, ox: number, oy: number]
export type Pt = [number, number]
/** A dense sample of a curve; `c` = a real corner, so the outline turns sharply here. */
export interface Dot { x: number; y: number; c?: boolean }

const len = (x: number, y: number) => Math.hypot(x, y)
const r1 = (n: number) => Math.round(n * 10) / 10

const straight = (a: Nd, b: Nd) => !a[4] && !a[5] && !b[2] && !b[3]
export function bez(a: Nd, b: Nd, t: number): Pt {
  const [x1, y1, x2, y2] = [a[0] + a[4], a[1] + a[5], b[0] + b[2], b[1] + b[3]]
  const u = 1 - t
  const [q0, q1, q2, q3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return [q0 * a[0] + q1 * x1 + q2 * x2 + q3 * b[0], q0 * a[1] + q1 * y1 + q2 * y2 + q3 * b[1]]
}
/** Does the curve turn sharply at this point? */
export function isCorner(n: Nd, prev?: Nd, next?: Nd): boolean {
  const i: Pt = n[2] || n[3] ? [n[2], n[3]] : prev ? [prev[0] + prev[4] - n[0], prev[1] + prev[5] - n[1]] : [0, 0]
  const o: Pt = n[4] || n[5] ? [n[4], n[5]] : next ? [next[0] + next[2] - n[0], next[1] + next[3] - n[1]] : [0, 0]
  const l = len(...i) * len(...o)
  return l > 0 && (i[0] * o[0] + i[1] * o[1]) / l > -0.985
}

/** The curve as points, about `step` apart where it bends; straight parts stay two points. */
export function sample(nodes: Nd[], closed: boolean, step = 14): Dot[] {
  const n = nodes.length
  if (n < 2) return nodes.map(([x, y]) => ({ x, y }))
  const out: Dot[] = []
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const [a, b] = [nodes[i], nodes[(i + 1) % n]]
    const prev = closed || i ? nodes[(i - 1 + n) % n] : undefined
    const at = straight(a, b)
    out.push({ x: a[0], y: a[1], ...(isCorner(a, prev, b) || (!closed && i === 0) || (at && prev && !straight(prev, a)) || (!at && prev && straight(prev, a)) ? { c: true } : {}) })
    if (at) continue
    const l = len(a[4], a[5]) + len(b[0] + b[2] - a[0] - a[4], b[1] + b[3] - a[1] - a[5]) + len(b[2], b[3])
    const k = Math.min(40, Math.max(3, Math.ceil(l / step)))
    for (let j = 1; j < k; j++) { const [x, y] = bez(a, b, j / k); out.push({ x, y }) }
  }
  if (!closed) out.push({ x: nodes[n - 1][0], y: nodes[n - 1][1], c: true })
  return out
}

export const area = (p: { x: number; y: number }[]) => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q.x * n.y - n.x * q.y }, 0) / 2
export function inside(p: { x: number; y: number }[], x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) hit = !hit
  return hit
}
/** The real extent of curves (their points and bends, not their handles). */
export function extent(list: { nodes: Nd[]; closed: boolean }[]): { x: number; y: number; w: number; h: number } | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const p of list) for (const d of sample(p.nodes, p.closed, 6)) { x0 = Math.min(x0, d.x); y0 = Math.min(y0, d.y); x1 = Math.max(x1, d.x); y1 = Math.max(y1, d.y) }
  return x1 >= x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

/** The curve as an SVG path, after `f` moved every point. */
export function pathOf(nodes: Nd[], closed: boolean, f: (x: number, y: number) => Pt = (x, y) => [x, y]): string {
  if (!nodes.length) return ''
  const p = (x: number, y: number) => { const [a, b] = f(x, y); return `${r1(a)} ${r1(b)}` }
  let d = `M${p(nodes[0][0], nodes[0][1])}`
  const n = nodes.length
  for (let i = 1; i <= (closed ? n : n - 1); i++) {
    const [a, b] = [nodes[i - 1], nodes[i % n]]
    if (straight(a, b)) { if (i < n) d += `L${p(b[0], b[1])}` } else d += `C${p(a[0] + a[4], a[1] + a[5])} ${p(b[0] + b[2], b[1] + b[3])} ${p(b[0], b[1])}`
  }
  return closed ? `${d}Z` : d
}

export interface Contour { n: Nd[]; z: boolean }
/** Reads an SVG path (all commands, arcs included) into points with handles; anything else in it ends it. */
export function parsePath(d: string, max = 600): Contour[] {
  const out: Contour[] = []
  let cur: Contour | null = null
  let [x, y, sx, sy, count] = [0, 0, 0, 0, 0]
  let last = ''
  const start = () => { if (!cur) { cur = { n: [[x, y, 0, 0, 0, 0]], z: false }; out.push(cur); [sx, sy] = [x, y] } return cur.n }
  const curve = (x1: number, y1: number, x2: number, y2: number, ex: number, ey: number) => { const n = start(); const p = n[n.length - 1]; p[4] = x1 - p[0]; p[5] = y1 - p[1]; n.push([ex, ey, x2 - ex, y2 - ey, 0, 0]); x = ex; y = ey }
  for (const [, c, args] of d.matchAll(/([a-df-z])([^a-df-z]*)/gi)) {
    const C = c.toUpperCase()
    const a = (args.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[C]
    if (size === undefined) break
    if (C === 'Z') {
      const o = cur as Contour | null
      if (o) {
        const [f, p] = [o.n[0], o.n[o.n.length - 1]]
        if (o.n.length > 2 && len(f[0] - p[0], f[1] - p[1]) < 0.05) { o.n.pop(); f[2] = p[2]; f[3] = p[3] }
        o.z = true
      }
      ;[x, y] = [sx, sy]
      cur = null; last = C
      continue
    }
    for (let i = 0; i + size <= a.length && count < max; i += size) {
      count++
      const g = a.slice(i, i + size)
      const [ox, oy] = c === C ? [0, 0] : [x, y]
      if (C === 'M' && i === 0) { x = ox + g[0]; y = oy + g[1]; cur = null; start() }
      else if (C === 'M' || C === 'L' || C === 'H' || C === 'V') { const [ex, ey] = C === 'H' ? [ox + g[0], y] : C === 'V' ? [x, oy + g[0]] : [ox + g[0], oy + g[1]]; start().push([ex, ey, 0, 0, 0, 0]); x = ex; y = ey }
      else if (C === 'C') curve(ox + g[0], oy + g[1], ox + g[2], oy + g[3], ox + g[4], oy + g[5])
      else if (C === 'S') { const p = start().at(-1) as Nd; const smooth = 'CS'.includes(last) && last !== ''; curve(x - (smooth ? p[2] : 0), y - (smooth ? p[3] : 0), ox + g[0], oy + g[1], ox + g[2], oy + g[3]) }
      else if (C === 'Q' || C === 'T') {
        const p = start().at(-1) as Nd
        const smooth = 'QT'.includes(last) && last !== ''
        const [qx, qy, ex, ey] = C === 'Q' ? [ox + g[0], oy + g[1], ox + g[2], oy + g[3]] : [x - (smooth ? p[2] * 1.5 : 0), y - (smooth ? p[3] * 1.5 : 0), ox + g[0], oy + g[1]]
        curve(x + ((qx - x) * 2) / 3, y + ((qy - y) * 2) / 3, ex + ((qx - ex) * 2) / 3, ey + ((qy - ey) * 2) / 3, ex, ey)
      } else for (const q of arc(x, y, g[0], g[1], g[2], !!g[3], !!g[4], ox + g[5], oy + g[6])) curve(...q)
      last = C
    }
    last = C
  }
  return out.filter((q) => q.n.length > 1 && q.n.every((n) => n.every((v) => Number.isFinite(v))))
}
/** An SVG arc as Bézier curves (SVG 1.1, appendix F.6). */
function arc(x0: number, y0: number, rx0: number, ry0: number, turn: number, large: boolean, sweep: boolean, x1: number, y1: number): [number, number, number, number, number, number][] {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)]
  if (rx < 1e-6 || ry < 1e-6 || (x0 === x1 && y0 === y1)) return [[x0, y0, x1, y1, x1, y1]]
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  const [mx, my] = [(x0 - x1) / 2, (y0 - y1) / 2]
  const [px, py] = [c * mx + s * my, -s * mx + c * my]
  const over = (px * px) / (rx * rx) + (py * py) / (ry * ry)
  if (over > 1) { rx *= Math.sqrt(over); ry *= Math.sqrt(over) }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px)))
  const [qx, qy] = [(k * rx * py) / ry, (-k * ry * px) / rx]
  const [cx, cy] = [c * qx - s * qy + (x0 + x1) / 2, s * qx + c * qy + (y0 + y1) / 2]
  const a0 = Math.atan2((py - qy) / ry, (px - qx) / rx)
  let da = Math.atan2((-py - qy) / ry, (-px - qx) / rx) - a0
  if (sweep && da < 0) da += 2 * Math.PI
  if (!sweep && da > 0) da -= 2 * Math.PI
  const n = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6))
  const t = (4 / 3) * Math.tan(da / n / 4)
  const at = (u: number, v: number): Pt => [cx + c * rx * u - s * ry * v, cy + s * rx * u + c * ry * v]
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = [a0 + (da * i) / n, a0 + (da * (i + 1)) / n]
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]
    return [...at(ca - t * sa, sa + t * ca), ...at(cb + t * sb, sb - t * cb), ...(i === n - 1 ? ([x1, y1] as Pt) : at(cb, sb))] as [number, number, number, number, number, number]
  })
}

/** Puts a point into the curve between i and i + 1 without changing its shape. */
export function splitAt(nodes: Nd[], i: number, t: number): Nd[] {
  const n = nodes.length
  const [a, b] = [nodes[i], nodes[(i + 1) % n]]
  if (straight(a, b)) { const m: Nd = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, 0, 0, 0]; return [...nodes.slice(0, i + 1), m, ...nodes.slice(i + 1)] }
  const mix = (p: Pt, q: Pt): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  const [p0, p1, p2, p3]: Pt[] = [[a[0], a[1]], [a[0] + a[4], a[1] + a[5]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1]]]
  const [q0, q1, q2] = [mix(p0, p1), mix(p1, p2), mix(p2, p3)]
  const [s0, s1] = [mix(q0, q1), mix(q1, q2)]
  const m = mix(s0, s1)
  const out = nodes.map((x) => [...x] as Nd)
  out[i] = [a[0], a[1], a[2], a[3], q0[0] - a[0], q0[1] - a[1]]
  out[(i + 1) % n] = [b[0], b[1], q2[0] - b[0], q2[1] - b[1], b[4], b[5]]
  out.splice(i + 1, 0, [m[0], m[1], s0[0] - m[0], s0[1] - m[1], s1[0] - m[0], s1[1] - m[1]])
  return out
}

// ─── A line drawn by hand → a clean curve ────────────────────────────────────────────────────────
/** Least-squares Bézier fitting (Schneider 1990): as few points as keep within `err` of the hand. */
export function fitCurve(raw: Pt[], err: number, closed = false): Nd[] {
  const pts: Pt[] = []
  for (const p of raw) if (!pts.length || len(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > err * 0.25) pts.push(p)
  if (pts.length < 2) return pts.map(([x, y]) => [x, y, 0, 0, 0, 0])
  if (closed) pts.push([...pts[0]])
  // Sharp turns stay sharp: the hand is cut there and each part is fitted by itself.
  const cuts = [0]
  const reach = Math.max(2, Math.round((err * 5) / Math.max(0.5, len(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) + err * 0.5)))
  for (let i = 2; i < pts.length - 2; i++) {
    const a = pts[Math.max(0, i - reach)]; const b = pts[Math.min(pts.length - 1, i + reach)]; const p = pts[i]
    const [ux, uy, vx, vy] = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]]
    const l = len(ux, uy) * len(vx, vy)
    if (l > err * err * 9 && (ux * vx + uy * vy) / l < 0.35 && i - cuts[cuts.length - 1] > reach) cuts.push(i)
  }
  cuts.push(pts.length - 1)
  const nodes: Nd[] = [[pts[0][0], pts[0][1], 0, 0, 0, 0]]
  for (let i = 1; i < cuts.length; i++) {
    const part = pts.slice(cuts[i - 1], cuts[i] + 1)
    if (part.length >= 2) fit(part, tangent(part, 0, 1), tangent(part, part.length - 1, -1), err, nodes, 0)
  }
  if (closed && nodes.length > 2) {
    const end = nodes.pop() as Nd
    nodes[0] = [nodes[0][0], nodes[0][1], end[2], end[3], nodes[0][4], nodes[0][5]]
    // The seam where the hand came back is smooth unless it met at an angle.
    const n = nodes[0]
    const l = len(n[2], n[3]) * len(n[4], n[5])
    if (l > 0 && (n[2] * n[4] + n[3] * n[5]) / l < -0.6) { const a = Math.atan2(n[5] - n[3], n[4] - n[2]); const [li, lo] = [len(n[2], n[3]), len(n[4], n[5])]; nodes[0] = [n[0], n[1], -Math.cos(a) * li, -Math.sin(a) * li, Math.cos(a) * lo, Math.sin(a) * lo] }
  }
  return nodes.map((n) => n.map(r1) as Nd)
}
function tangent(p: Pt[], i: number, dir: 1 | -1): Pt {
  const j = Math.min(p.length - 1, Math.max(0, i + dir * Math.min(3, p.length - 1)))
  const [x, y] = [p[j][0] - p[i][0], p[j][1] - p[i][1]]
  const l = len(x, y) || 1
  return [x / l, y / l]
}
function fit(p: Pt[], t1: Pt, t2: Pt, err: number, out: Nd[], depth: number): void {
  const n = p.length
  const add = (a: number, b: number) => { const prev = out[out.length - 1]; prev[4] = t1[0] * a; prev[5] = t1[1] * a; out.push([p[n - 1][0], p[n - 1][1], t2[0] * b, t2[1] * b, 0, 0]) }
  const whole = len(p[n - 1][0] - p[0][0], p[n - 1][1] - p[0][1])
  if (n === 2) { out.push([p[1][0], p[1][1], 0, 0, 0, 0]); return }
  // A straight pull of the hand is a straight line.
  if (whole > 0 && p.every((q) => Math.abs((q[0] - p[0][0]) * (p[n - 1][1] - p[0][1]) - (q[1] - p[0][1]) * (p[n - 1][0] - p[0][0])) / whole < err * 0.75)) { out.push([p[n - 1][0], p[n - 1][1], 0, 0, 0, 0]); return }
  const u = [0]
  for (let i = 1; i < n; i++) u.push(u[i - 1] + len(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  const total = u[n - 1] || 1
  for (let i = 0; i < n; i++) u[i] /= total
  let worst = 0
  let at = n >> 1
  for (let round = 0; round < 5; round++) {
    let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0]
    for (let i = 0; i < n; i++) {
      const [t, v] = [u[i], 1 - u[i]]
      const [b0, b1, b2, b3] = [v * v * v, 3 * v * v * t, 3 * v * t * t, t * t * t]
      const [ax, ay, bx, by] = [t1[0] * b1, t1[1] * b1, t2[0] * b2, t2[1] * b2]
      c00 += ax * ax + ay * ay; c01 += ax * bx + ay * by; c11 += bx * bx + by * by
      const [tx, ty] = [p[i][0] - (p[0][0] * (b0 + b1) + p[n - 1][0] * (b2 + b3)), p[i][1] - (p[0][1] * (b0 + b1) + p[n - 1][1] * (b2 + b3))]
      x0 += ax * tx + ay * ty; x1 += bx * tx + by * ty
    }
    const det = c00 * c11 - c01 * c01
    let a = det ? (x0 * c11 - x1 * c01) / det : 0
    let b = det ? (c00 * x1 - c01 * x0) / det : 0
    if (a < whole * 0.02 || b < whole * 0.02 || a > total * 2 || b > total * 2) a = b = total / 3
    const [na, nb]: Nd[] = [[p[0][0], p[0][1], 0, 0, t1[0] * a, t1[1] * a], [p[n - 1][0], p[n - 1][1], t2[0] * b, t2[1] * b, 0, 0]]
    worst = 0
    for (let i = 1; i < n - 1; i++) {
      const q = bez(na, nb, u[i])
      const e = len(q[0] - p[i][0], q[1] - p[i][1])
      if (e > worst) { worst = e; at = i }
    }
    if (worst < err) { add(a, b); return }
    if (worst > err * 5) break
    // Newton's step: a better place on the curve for every point of the hand.
    for (let i = 1; i < n - 1; i++) {
      const [q, h] = [bez(na, nb, u[i]), 1e-3]
      const [q1, q2] = [bez(na, nb, u[i] + h), bez(na, nb, u[i] - h)]
      const [dx, dy, ex, ey] = [(q1[0] - q2[0]) / (2 * h), (q1[1] - q2[1]) / (2 * h), (q1[0] - 2 * q[0] + q2[0]) / (h * h), (q1[1] - 2 * q[1] + q2[1]) / (h * h)]
      const [fx, fy] = [q[0] - p[i][0], q[1] - p[i][1]]
      const den = dx * dx + dy * dy + fx * ex + fy * ey
      if (Math.abs(den) > 1e-6) u[i] = Math.min(1, Math.max(0, u[i] - (fx * dx + fy * dy) / den))
    }
  }
  if (depth > 9) { add(total / 3, total / 3); return }
  at = Math.min(n - 2, Math.max(1, at))
  const [a, b] = [p[Math.max(0, at - 2)], p[Math.min(n - 1, at + 2)]]
  const l = len(b[0] - a[0], b[1] - a[1]) || 1
  const mid: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  fit(p.slice(0, at + 1), t1, [-mid[0], -mid[1]], err, out, depth + 1)
  fit(p.slice(at), mid, t2, err, out, depth + 1)
}

/** What the hand probably meant: a straight line, a circle, a rectangle or a triangle; null = none of them. */
export function guessShape(raw: Pt[], closed: boolean): { nodes: Nd[]; closed: boolean } | null {
  if (raw.length < 6) return null
  const xs = raw.map((p) => p[0]); const ys = raw.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const [w, h] = [x1 - x0, y1 - y0]
  const size = Math.max(w, h)
  const [a, b] = [raw[0], raw[raw.length - 1]]
  const l = len(b[0] - a[0], b[1] - a[1])
  if (!closed) {
    if (l > size * 0.8 && raw.every((q) => Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l < l * 0.045)) return { nodes: [[a[0], a[1], 0, 0, 0, 0], [b[0], b[1], 0, 0, 0, 0]], closed: false }
    return null
  }
  const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, w / 2, h / 2]
  if (rx < 4 || ry < 4) return null
  const off = raw.map((p) => Math.abs(len((p[0] - cx) / rx, (p[1] - cy) / ry) - 1))
  if (Math.max(...off) < 0.2 && off.reduce((s, v) => s + v, 0) / off.length < 0.075) {
    const even = Math.abs(rx - ry) / Math.max(rx, ry) < 0.16
    return { nodes: ellipse(cx, cy, even ? (rx + ry) / 2 : rx, even ? (rx + ry) / 2 : ry), closed: true }
  }
  const nodes = fitCurve(raw, size * 0.05, true)
  const flat = nodes.every((n, i) => straight(n, nodes[(i + 1) % nodes.length]))
  if (flat && nodes.length === 4) {
    const near = nodes.every((n) => Math.min(Math.abs(n[0] - x0), Math.abs(n[0] - x1)) < size * 0.14 && Math.min(Math.abs(n[1] - y0), Math.abs(n[1] - y1)) < size * 0.14)
    if (near) return { nodes: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x, y, 0, 0, 0, 0] as Nd), closed: true }
  }
  return flat && nodes.length <= 6 ? { nodes, closed: true } : null
}
export const KAPPA = 0.5523
export const ellipse = (cx: number, cy: number, rx: number, ry: number): Nd[] => {
  const [a, b] = [rx * KAPPA, ry * KAPPA]
  return [[cx + rx, cy, 0, -b, 0, b], [cx, cy + ry, a, 0, -a, 0], [cx - rx, cy, 0, b, 0, -b], [cx, cy - ry, -a, 0, a, 0]].map((n) => n.map(r1) as Nd)
}

// ─── A line given a thickness ────────────────────────────────────────────────────────────────────
export interface Pen {
  /** Half of the thickness for a line running in this direction (radians), at this share of its length. */
  half: (dir: number, at: number) => number
  ends: 'round' | 'flat'
  /** Flat ends of upright lines are cut along these heights, as in type. */
  levels?: number[]
  /** How upright (sine of its direction) a line has to be to be cut along a level. */
  upright?: number
  sharp?: boolean
}

/** The outline(s) of a line drawn with a pen, all turning the same way (fill with "nonzero"). */
export function outlineOf(dots: Dot[], closed: boolean, pen: Pen): Dot[][] {
  const p = dots.filter((d, i) => !i || len(d.x - dots[i - 1].x, d.y - dots[i - 1].y) > 0.01)
  if (closed && p.length > 2 && len(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) < 0.01) p.pop()
  if (!p.length) return []
  if (p.length === 1) { const r = pen.half(0, 0.5); return [round(p[0].x, p[0].y, r, 0, Math.PI * 2, 14).map(([x, y]) => ({ x, y }))] }
  const n = p.length
  const along = [0]
  for (let i = 1; i < n; i++) along.push(along[i - 1] + len(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y))
  const total = along[n - 1] + (closed ? len(p[0].x - p[n - 1].x, p[0].y - p[n - 1].y) : 0) || 1
  const dir = (i: number) => { const [a, b] = [p[(i + n) % n], p[(i + 1 + n) % n]]; return Math.atan2(b.y - a.y, b.x - a.x) }
  const left: Dot[] = []
  const right: Dot[] = []
  const put = (list: Dot[], x: number, y: number, c?: boolean) => list.push({ x, y, ...(c ? { c: true } : {}) })
  const from = closed ? 0 : 1
  const to = closed ? n : n - 1
  const side = (i: number, d: number, at: number): [Pt, Pt] => { const h = pen.half(d, at); const [x, y] = [Math.sin(d) * h, -Math.cos(d) * h]; return [[p[i].x + x, p[i].y + y], [p[i].x - x, p[i].y - y]] }
  if (!closed) { const [l, r] = side(0, dir(0), 0); put(left, ...l, true); put(right, ...r, true) }
  for (let i = from; i < to; i++) {
    const [d0, d1] = [dir(i - 1), dir(i)]
    let turn = d1 - d0
    while (turn > Math.PI) turn -= 2 * Math.PI
    while (turn < -Math.PI) turn += 2 * Math.PI
    const at = along[i] / total
    if (!p[i].c && Math.abs(turn) < 0.9) {
      const [l, r] = side(i, d0 + turn / 2, at)
      put(left, ...l); put(right, ...r)
      continue
    }
    const [l0, r0] = side(i, d0, at)
    const [l1, r1] = side(i, d1, at)
    if (Math.abs(turn) < 0.12) { put(left, ...l0, true); put(left, ...l1, true); put(right, ...r0, true); put(right, ...r1, true); continue }
    // The outer side of a corner is rounded or drawn to a point, the inner one goes through the middle.
    const [outer, inner, o0, o1, i0, i1] = turn > 0 ? [left, right, l0, l1, r0, r1] : [right, left, r0, r1, l0, l1]
    put(inner, ...i0, true); put(inner, p[i].x, p[i].y, true); put(inner, ...i1, true)
    if (pen.ends === 'round' && !pen.sharp) {
      const h = (pen.half(d0, at) + pen.half(d1, at)) / 2
      put(outer, ...o0, true)
      const a0 = d0 + (turn > 0 ? -Math.PI / 2 : Math.PI / 2)
      for (const q of round(p[i].x, p[i].y, h, a0, a0 + turn, Math.max(2, Math.ceil(Math.abs(turn) / 0.45))).slice(1, -1)) put(outer, ...q)
      put(outer, ...o1, true)
    } else {
      const cos = Math.cos(turn / 2)
      put(outer, ...o0, true)
      const [ax, ay, ux, uy, vx, vy] = [o0[0], o0[1], Math.cos(d0), Math.sin(d0), Math.cos(d1), Math.sin(d1)]
      const den = ux * vy - uy * vx
      const t = Math.abs(den) > 1e-3 ? ((o1[0] - ax) * vy - (o1[1] - ay) * vx) / den : 0
      const [tx, ty] = [ax + ux * t, ay + uy * t]
      // A point that would stand out above a capital or below the line is cut flat there, as in type.
      const level = near(pen.levels, p[i].y, pen.half(Math.PI / 2, at) * 1.2)
      const up = (level ?? 0) - p[i].y
      const cut = (x: number, y: number, cx: number, cy: number): Pt => [x + (cx * ((level as number) - y)) / cy, level as number]
      if (level !== undefined && t > 0 && Math.abs(uy) > 0.3 && Math.abs(vy) > 0.3 && up * (ty - level) > 0 && (level - ay) * up >= 0 && (level - o1[1]) * up >= 0) { put(outer, ...cut(ax, ay, ux, uy), true); put(outer, ...cut(o1[0], o1[1], vx, vy), true) }
      else if (Math.abs(cos) > 0.42 && t) put(outer, tx, ty, true)
      put(outer, ...o1, true)
    }
  }
  if (closed) return [left, right.reverse()].map((x, i) => (i ? x : x)).filter((x) => x.length > 2)
  { const [l, r] = side(n - 1, dir(n - 2), 1); put(left, ...l, true); put(right, ...r, true) }
  // The ends: round, or cut — along a level of the alphabet when the line stands on one.
  const cap = (i: number, d: number, a: Dot, b: Dot): Dot[] => {
    const h = len(a.x - b.x, a.y - b.y) / 2
    if (h < 0.4) return []
    if (pen.ends === 'round') return round(p[i].x, p[i].y, h, Math.atan2(a.y - p[i].y, a.x - p[i].x), Math.atan2(a.y - p[i].y, a.x - p[i].x) + Math.PI, 7).slice(1, -1).map(([x, y]) => ({ x, y }))
    const q = p[i ? i - 1 : 1]
    const level = Math.abs(Math.sin(d)) > (pen.upright ?? 0.42) && len(q.x - p[i].x, q.y - p[i].y) > h * 0.9 ? near(pen.levels, p[i].y, h * 1.7) : undefined
    if (level !== undefined) for (const q of [a, b]) { const t = (level - q.y) / Math.sin(d); q.x += Math.cos(d) * t; q.y = level }
    return []
  }
  const end = cap(n - 1, dir(n - 2), left[left.length - 1], right[right.length - 1])
  const start = cap(0, dir(0) + Math.PI, right[0], left[0])
  return [[...left, ...end, ...right.reverse(), ...start]]
}
const near = (levels: number[] | undefined, y: number, max: number) => levels?.filter((v) => Math.abs(v - y) < max).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0]
function round(cx: number, cy: number, r: number, a: number, b: number, n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r] as Pt })
}

/** An outline as a path: its samples steer smooth curves, its corners stay corners. */
export function dotsPath(d: Dot[], f: (x: number, y: number) => Pt = (x, y) => [x, y]): string {
  const n = d.length
  if (n < 3) return ''
  const P = (x: number, y: number) => { const [a, b] = f(x, y); return `${r1(a)} ${r1(b)}` }
  const mid = (a: Dot, b: Dot): Pt => [(a.x + b.x) / 2, (a.y + b.y) / 2]
  const s = Math.max(0, d.findIndex((q) => q.c))
  const has = !!d[s]?.c
  let out = `M${has ? P(d[s].x, d[s].y) : P(...mid(d[n - 1], d[0]))}`
  for (let i = has ? 1 : 0; i < (has ? n + 1 : n); i++) {
    const a = d[(s + i) % n]
    if (a.c) { out += `L${P(a.x, a.y)}`; continue }
    const b = d[(s + i + 1) % n]
    out += `Q${P(a.x, a.y)} ${b.c ? P(b.x, b.y) : P(...mid(a, b))}`
  }
  return `${out}Z`
}
