// Content Creator — the built-in graphics of a design as SVG text: shapes, plates under words and
// frames. Pure and deterministic (the same drawing in the browser's preview and in the picture burned
// on the server). Original shapes only. Colours come in as cleaned hex values.

export const SHAPES = [
  'rect', 'ellipse', 'line', 'triangle', 'diamond', 'star', 'burst', 'heart', 'sparkle', 'bolt', 'arrow', 'curl', 'blob', 'wave', 'bubble', 'half', 'ring', 'check', 'cross', 'scribble',
  'torn', 'brush', 'tape', 'dots', 'stripes', 'rays', 'grid',
] as const
export type ShapeKind = (typeof SHAPES)[number]
export const PLATES = ['none', 'box', 'lines', 'pill', 'key', 'underline', 'torn', 'ribbon', 'brush', 'circle', 'seal', 'tag', 'own'] as const
export type PlateKind = (typeof PLATES)[number]
export const FRAMES = ['line', 'double', 'dashed', 'corners', 'round', 'arch', 'polaroid', 'film', 'stamp', 'own'] as const
export type FrameKind = (typeof FRAMES)[number]

/** A colour or a gradient, colours already resolved to hex. angle 0 = to the right, 90 = down. */
export interface Fill { a: string; b: string | null; oa: number; ob: number; angle: number }
export interface Edge { w: number; c: string }
export interface Shade { kind: 'none' | 'soft' | 'hard' | 'glow' | 'block'; c: string; size: number }

const r1 = (n: number) => Math.round(n * 10) / 10
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 ${r1(w)} ${r1(h)}">${body}</svg>`
export const svgUri = (s: string) => `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa(s) : Buffer.from(s).toString('base64')}`

/** Small seeded noise in −1…1: the same edge every time. */
function noise(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return (s / 0xffffffff) * 2 - 1
  }
}

const P = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`
function roundRect(x: number, y: number, w: number, h: number, r0: number): string {
  const r = Math.min(r0, w / 2, h / 2)
  if (r < 0.5) return `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`
  const a = (dx: number, dy: number) => `a${r1(r)} ${r1(r)} 0 0 1 ${r1(dx)} ${r1(dy)}`
  return `M${r1(x + r)} ${r1(y)}h${r1(w - 2 * r)}${a(r, r)}v${r1(h - 2 * r)}${a(-r, r)}h${r1(2 * r - w)}${a(-r, -r)}v${r1(2 * r - h)}${a(r, -r)}Z`
}
/** A smooth closed curve through points. */
function smooth(pts: [number, number][]): string {
  const n = pts.length
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]]
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`
  }
  return `${d}Z`
}
const around = (n: number, w: number, h: number, r: (i: number) => number, from = -Math.PI / 2): [number, number][] =>
  Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2; const k = r(i); return [w / 2 + (Math.cos(a) * w * k) / 2, h / 2 + (Math.sin(a) * h * k) / 2] })

/** The two torn edges of a strip, `y` and what is left of the height, jagged by a seeded noise. */
function tornPath(w: number, h: number, top: number, rough = 1): string {
  const rnd = noise(Math.round(w * 7 + h))
  const n = Math.max(8, Math.round(w / 16))
  const edge = (y: number, back: boolean) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const k = back ? n - i : i; return [(k / n) * w, y + (Math.sin(k * 0.55 + y) * 0.018 + rnd() * 0.03) * Math.min(h, w * 0.5) * rough] })
  return P([...edge(top, false), ...edge(h - top, true)])
}
function brushPath(w: number, h: number): string {
  const rnd = noise(Math.round(w + h * 3))
  const rows = 9
  let d = ''
  for (let i = 0; i < rows; i++) {
    const y = (i / rows) * h
    const a = Math.abs(rnd()) * w * 0.05
    const b = w - Math.abs(rnd()) * w * 0.06
    d += `M${r1(a)} ${r1(y)}Q${r1(w / 2)} ${r1(y + rnd() * h * 0.04)} ${r1(b)} ${r1(y)}V${r1(Math.min(h, y + h / rows + h * 0.03))}H${r1(a + w * 0.012)}Z` // the strokes overlap: a gap between them would run through the words
  }
  return d
}

// ─── Shapes ──────────────────────────────────────────────────────────────────────────────────────
interface Drawn { d: string; /** Drawn as a stroke this wide instead of a filled area. */ line?: number; round?: boolean; even?: boolean }
/** Which of the two extra settings a shape has: rounded corners, and "detail" (count / thickness). */
export const SHAPE_HAS: Record<ShapeKind, { radius?: boolean; detail?: boolean }> = {
  rect: { radius: true }, ellipse: {}, line: {}, triangle: { radius: true }, diamond: { radius: true }, star: { radius: true, detail: true }, burst: { detail: true }, heart: {}, sparkle: { detail: true }, bolt: { radius: true },
  arrow: { detail: true }, curl: { detail: true }, blob: { detail: true }, wave: { detail: true }, bubble: { radius: true, detail: true }, half: {}, ring: { detail: true }, check: { detail: true }, cross: { detail: true }, scribble: { detail: true },
  torn: { detail: true }, brush: {}, tape: {}, dots: { detail: true }, stripes: { detail: true }, rays: { detail: true }, grid: { detail: true },
}

function shapePath(kind: ShapeKind, w: number, h: number, radius: number, detail: number): Drawn {
  const s = Math.min(w, h)
  const k = detail / 100
  const thick = s * (0.04 + k * 0.2)
  switch (kind) {
    case 'ellipse': return { d: `M0 ${r1(h / 2)}A${r1(w / 2)} ${r1(h / 2)} 0 1 1 ${r1(w)} ${r1(h / 2)}A${r1(w / 2)} ${r1(h / 2)} 0 1 1 0 ${r1(h / 2)}Z` }
    case 'line': return { d: `M${r1(h / 2)} ${r1(h / 2)}H${r1(Math.max(h / 2 + 1, w - h / 2))}`, line: h, round: true }
    case 'triangle': return { d: P([[w / 2, 0], [w, h], [0, h]]) }
    case 'diamond': return { d: P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) }
    case 'star': { const n = 4 + Math.round(k * 8); return { d: P(around(n * 2, w, h, (i) => (i % 2 ? 0.42 + k * 0.22 : 1))) } }
    case 'burst': { const n = 10 + Math.round(k * 26); return { d: P(around(n * 2, w, h, (i) => (i % 2 ? 0.8 + k * 0.08 : 1))) } }
    case 'sparkle': {
      const c = 0.06 + (1 - k) * 0.2
      const q = (x: number, y: number) => `${r1(w / 2 + x * w * c)} ${r1(h / 2 + y * h * c)}`
      return { d: `M${r1(w / 2)} 0Q${q(1, -1)} ${r1(w)} ${r1(h / 2)}Q${q(1, 1)} ${r1(w / 2)} ${r1(h)}Q${q(-1, 1)} 0 ${r1(h / 2)}Q${q(-1, -1)} ${r1(w / 2)} 0Z` }
    }
    case 'bolt': return { d: P([[w * 0.62, 0], [w * 0.08, h * 0.56], [w * 0.44, h * 0.56], [w * 0.34, h], [w * 0.92, h * 0.4], [w * 0.55, h * 0.4]]) }
    case 'heart': return { d: `M${r1(w / 2)} ${r1(h)}C${r1(w * 0.1)} ${r1(h * 0.68)} 0 ${r1(h * 0.48)} 0 ${r1(h * 0.28)}C0 ${r1(h * 0.1)} ${r1(w * 0.13)} 0 ${r1(w * 0.27)} 0C${r1(w * 0.38)} 0 ${r1(w * 0.46)} ${r1(h * 0.07)} ${r1(w / 2)} ${r1(h * 0.17)}C${r1(w * 0.54)} ${r1(h * 0.07)} ${r1(w * 0.62)} 0 ${r1(w * 0.73)} 0C${r1(w * 0.87)} 0 ${r1(w)} ${r1(h * 0.1)} ${r1(w)} ${r1(h * 0.28)}C${r1(w)} ${r1(h * 0.48)} ${r1(w * 0.9)} ${r1(h * 0.68)} ${r1(w / 2)} ${r1(h)}Z` }
    case 'arrow': { const t = h * (0.12 + k * 0.3); const head = Math.min(w * 0.6, h * 0.9); return { d: P([[0, (h - t) / 2], [w - head, (h - t) / 2], [w - head, 0], [w, h / 2], [w - head, h], [w - head, (h + t) / 2], [0, (h + t) / 2]]) } }
    case 'curl': { const m = thick / 2; const a = Math.min(w, h) * 0.26; return { d: `M${r1(m)} ${r1(h * 0.24)}C${r1(w * 0.3)} ${r1(m)} ${r1(w * 0.72)} ${r1(h * 0.1)} ${r1(w * 0.8)} ${r1(h - m)}M${r1(w * 0.8 - a)} ${r1(h - m - a * 0.75)}L${r1(w * 0.8)} ${r1(h - m)}L${r1(Math.min(w - m, w * 0.8 + a * 0.62))} ${r1(h - m - a)}`, line: thick * 0.7, round: true } }
    case 'blob': { const rnd = noise(11 + Math.round(detail)); return { d: smooth(around(5 + Math.round(k * 5), w, h, () => 0.86 + rnd() * 0.13)) } }
    case 'wave': {
      const n = 1 + Math.round(k * 6)
      const a = Math.min(h * 0.3, w / n / 5)
      let d = `M0 ${r1(a)}`
      for (let i = 0; i < n * 2; i++) d += `q${r1(w / n / 4)} ${r1(i % 2 ? a * 2 : -a * 2)} ${r1(w / n / 2)} 0`
      return { d: `${d}V${r1(h)}H0Z` }
    }
    case 'bubble': { const b = h * 0.8; const r = Math.min((radius / 100) * b, b / 2, w / 2); const x = w * (0.14 + k * 0.6); return { d: `${roundRect(0, 0, w, b, r)}${P([[x, b - 1], [x + w * 0.14, b - 1], [x + (k > 0.5 ? w * 0.15 : -w * 0.03), h]])}` } }
    case 'half': return { d: `M0 ${r1(h)}A${r1(w / 2)} ${r1(h)} 0 0 1 ${r1(w)} ${r1(h)}Z` }
    case 'ring': { const m = thick / 2; const rx = w / 2 - m; const ry = h / 2 - m; return { d: `M${r1(m)} ${r1(h / 2)}A${r1(rx)} ${r1(ry)} 0 1 1 ${r1(w - m)} ${r1(h / 2)}A${r1(rx)} ${r1(ry)} 0 1 1 ${r1(m)} ${r1(h / 2)}Z`, line: thick } }
    case 'check': { const m = thick / 2; return { d: `M${r1(m)} ${r1(h * 0.55)}L${r1(w * 0.36)} ${r1(h - m)}L${r1(w - m)} ${r1(m)}`, line: thick, round: true } }
    case 'cross': { const m = thick / 2; return { d: `M${r1(m)} ${r1(m)}L${r1(w - m)} ${r1(h - m)}M${r1(w - m)} ${r1(m)}L${r1(m)} ${r1(h - m)}`, line: thick, round: true } }
    case 'scribble': {
      const n = 3 + Math.round(k * 7)
      const m = h * 0.07
      const rnd = noise(29)
      let d = `M${r1(m)} ${r1(h * 0.75)}`
      for (let i = 1; i <= n; i++) { const x = m + ((w - 2 * m) * i) / n; const y = i % 2 ? m + Math.abs(rnd()) * h * 0.1 : h - m - Math.abs(rnd()) * h * 0.1; d += `Q${r1(x - (w / n) * 0.75)} ${r1(i % 2 ? m : h - m)} ${r1(x)} ${r1(y)}` }
      return { d, line: h * 0.12, round: true }
    }
    case 'torn': return { d: tornPath(w, h, Math.min(h * 0.05, w * 0.03), 0.3 + k * 1.4) }
    case 'brush': return { d: brushPath(w, h) }
    case 'tape': { const z = Math.max(3, h / 7); const pts: [number, number][] = []; for (let i = 0; i <= 7; i++) pts.push([i % 2 ? z * 0.55 : 0, (h * i) / 7]); for (let i = 7; i >= 0; i--) pts.push([w - (i % 2 ? z * 0.55 : 0), (h * i) / 7]); return { d: P(pts) } }
    case 'dots': {
      const step = Math.max(14, Math.min(w, h) / (2 + k * 16))
      const nx = Math.max(1, Math.min(60, Math.floor(w / step))); const ny = Math.max(1, Math.min(60, Math.floor(h / step)))
      const [sx, sy, r] = [w / nx, h / ny, step * 0.2]
      let d = ''
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) d += `M${r1((x + 0.5) * sx - r)} ${r1((y + 0.5) * sy)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`
      return { d }
    }
    case 'stripes': {
      const n = 3 + Math.round(k * 22)
      const step = (w + h) / n
      let d = ''
      for (let i = 0; i < n; i++) {
        // A slanted band cut by the rectangle: the points of the band's edges that lie on its border.
        const [a, b] = [i * step, i * step + step / 2]
        const on = (c: number): [[number, number], [number, number]] => [c <= w ? [c, 0] : [w, c - w], c <= h ? [0, c] : [c - h, h]]
        const [a1, a2] = on(a); const [b1, b2] = on(Math.min(b, w + h))
        d += P([a1, ...(a < w && b > w ? [[w, 0] as [number, number]] : []), b1, b2, ...(a < h && b > h ? [[0, h] as [number, number]] : []), a2])
      }
      return { d }
    }
    case 'rays': {
      const n = 8 + Math.round(k * 24)
      let d = ''
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const e = (t: number) => `${r1(w / 2 + (Math.cos(t) * w) / 2)} ${r1(h / 2 + (Math.sin(t) * h) / 2)}`; d += `M${r1(w / 2)} ${r1(h / 2)}L${e(a)}L${e(a + Math.PI / n)}Z` }
      return { d }
    }
    case 'grid': {
      const step = Math.max(16, Math.min(w, h) / (2 + k * 12))
      const nx = Math.round(w / step); const ny = Math.round(h / step)
      let d = ''
      for (let i = 0; i <= nx; i++) d += `M${r1((i * w) / nx)} 0V${r1(h)}`
      for (let i = 0; i <= ny; i++) d += `M0 ${r1((i * h) / ny)}H${r1(w)}`
      return { d, line: Math.max(2, step * 0.05) }
    }
    default: return { d: roundRect(0, 0, w, h, (radius / 100) * (s / 2)) }
  }
}

/** The gradient's line across a w × h rectangle, as CSS draws it (so text and shapes match). */
function gradient(id: string, f: Fill, w: number, h: number): string {
  const a = (f.angle * Math.PI) / 180
  const l = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2
  const [x, y] = [Math.cos(a) * l, Math.sin(a) * l]
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${r1(w / 2 - x)}" y1="${r1(h / 2 - y)}" x2="${r1(w / 2 + x)}" y2="${r1(h / 2 + y)}"><stop stop-color="${f.a}" stop-opacity="${f.oa / 100}"/><stop offset="1" stop-color="${f.b}" stop-opacity="${f.ob / 100}"/></linearGradient>`
}

/** How far a shape's shadow and outline reach out of its box (px). `u` = px per unit of size. */
export const shadeRoom = (s: Shade, u: number) => (s.kind === 'none' ? 0 : s.kind === 'hard' || s.kind === 'block' ? s.size * 0.36 * u : s.size * (s.kind === 'glow' ? 1.5 : 1.7) * u + 4)

/** How far the depth of a 3D thing goes to the right and down, and in how many copies it is drawn. */
export const depthOf = (s: Shade, u: number) => { const d = s.size * 0.32 * u; return { d, n: Math.min(60, Math.max(2, Math.ceil(d / 1.6))) } }
/** What lies behind a drawing: its shadow, the light from behind it, or its depth. */
function behind(s: Shade, u: number, room: number, W: number, H: number, body: string): string {
  if (s.kind === 'none') return ''
  if (s.kind === 'hard') { const d = r1(s.size * 0.32 * u); return `<g transform="translate(${d} ${d})">${body}</g>` }
  if (s.kind === 'block') { const { d, n } = depthOf(s, u); return `<defs><g id="k">${body}</g></defs>${Array.from({ length: n }, (_, i) => { const q = ((n - i) / n) * d; return `<use href="#k" transform="translate(${q.toFixed(2)} ${q.toFixed(2)})"/>` }).join('')}` }
  const box = `x="${-room}" y="${-room}" width="${r1(W)}" height="${r1(H)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"`
  const blur = (id: string, k: number) => `<filter id="${id}" ${box}><feGaussianBlur stdDeviation="${r1(s.size * k * u)}"/></filter>`
  if (s.kind === 'soft') return `${blur('b', 0.42)}<g filter="url(#b)" opacity=".55" transform="translate(0 ${r1(s.size * 0.25 * u)})">${body}</g>`
  // Light: a wide halo and a bright rim close to the edge.
  return `${blur('b', 0.42)}${blur('c', 0.14)}<g filter="url(#b)">${body}</g><g filter="url(#b)" opacity=".7">${body}</g><g filter="url(#c)">${body}</g>`
}

/** A drawing of `vw` × `vh` units stretched to w × h, with what lies behind it. Colours are hex. */
export function artSvg(paths: { d: string; fill: Fill | null; line: Edge; round: boolean }[], vw: number, vh: number, w: number, h: number, o: { shadow: Shade; flip: boolean; u: number }): { svg: string; room: number } {
  const room = Math.ceil(shadeRoom(o.shadow, o.u) + 2)
  const [kx, ky] = [w / vw, h / vh]
  const ends = (p: { round: boolean }) => (p.round ? ' stroke-linecap="round" stroke-linejoin="round"' : ' stroke-linejoin="miter"')
  const fit = `transform="${o.flip ? `translate(${r1(w)} 0) scale(${(-kx).toFixed(4)} ${ky.toFixed(4)})` : `scale(${kx.toFixed(4)} ${ky.toFixed(4)})`}"`
  const flat = paths.map((p) => `<path d="${p.d}" fill="${p.fill ? o.shadow.c : 'none'}" fill-rule="evenodd"${p.line.w > 0 ? ` stroke="${o.shadow.c}" stroke-width="${p.line.w}"${ends(p)}` : ''}/>`).join('')
  const defs = paths.map((p, i) => (p.fill?.b ? gradient(`g${i}`, p.fill, vw, vh) : '')).join('')
  const main = paths.map((p, i) => {
    const f = p.fill
    return `<path d="${p.d}" fill="${f ? (f.b === null ? f.a : `url(#g${i})`) : 'none'}"${f && f.b === null && f.oa < 100 ? ` fill-opacity="${f.oa / 100}"` : ''} fill-rule="evenodd"${p.line.w > 0 ? ` stroke="${p.line.c}" stroke-width="${p.line.w}"${ends(p)}` : ''}/>`
  }).join('')
  const [W, H] = [w + 2 * room, h + 2 * room]
  return { room, svg: svg(W, H, `${defs ? `<defs>${defs}</defs>` : ''}<g transform="translate(${room} ${room})">${behind(o.shadow, o.u, room, W, H, `<g ${fit}>${flat}</g>`)}<g ${fit}>${main}</g></g>`) }
}

/** A shape with its outline and shadow; the picture is `room` bigger than the box on every side. */
export function shapeSvg(kind: ShapeKind, w: number, h: number, o: { fill: Fill; line: Edge; radius: number; detail: number; shadow: Shade; u: number }): { svg: string; room: number } {
  const q = shapePath(kind, w, h, o.radius, o.detail)
  const edge = o.line.w * 0.5 * o.u
  const corner = !q.line && ['triangle', 'diamond', 'star', 'bolt'].includes(kind) ? (o.radius / 100) * Math.min(w, h) * 0.22 : 0
  const room = Math.ceil(shadeRoom(o.shadow, o.u) + edge + 2)
  const caps = q.round || corner ? ' stroke-linecap="round" stroke-linejoin="round"' : ''
  // Rounded corners of a pointed shape: a thick round outline in its own colour, on a smaller copy.
  const small = corner ? ` transform="translate(${r1(corner / 2)} ${r1(corner / 2)}) scale(${(1 - corner / w).toFixed(4)} ${(1 - corner / h).toFixed(4)})"` : ''
  const body = (paint: string, op: string, grow = 0) => q.line
    ? `<path d="${q.d}" fill="none" stroke="${paint}"${op ? ` stroke-opacity="${op}"` : ''} stroke-width="${r1(q.line + grow)}"${caps || ' stroke-linejoin="round"'}/>`
    : `<path d="${q.d}" fill="${paint}"${op ? ` fill-opacity="${op}"` : ''}${corner + grow ? ` stroke="${paint}"${op ? ` stroke-opacity="${op}"` : ''} stroke-width="${r1(corner + grow)}" stroke-linejoin="round"` : ''}${small}/>`
  const flat = o.fill.b === null
  // The outline normally lies under the fill; under one that can be seen through it is only a line.
  const thin = edge > 0.2 && !q.line && !corner && (o.fill.oa < 100 || (!flat && o.fill.ob < 100))
  const rim = (paint: string) => `<path d="${q.d}" fill="none" stroke="${paint}" stroke-width="${r1(edge)}" stroke-linejoin="round"/>`
  const main = `${thin ? rim(o.line.c) : edge > 0.2 ? body(o.line.c, '', edge * 2) : ''}${flat ? body(o.fill.a, o.fill.oa < 100 ? String(o.fill.oa / 100) : '') : body('url(#g)', '')}`
  const [W, H] = [w + 2 * room, h + 2 * room]
  const under = behind(o.shadow, o.u, room, W, H, thin && o.fill.oa < 30 ? rim(o.shadow.c) : body(o.shadow.c, '', edge * 2))
  return {
    room,
    svg: svg(W, H, `${flat ? '' : `<defs>${gradient('g', o.fill, w, h)}</defs>`}<g transform="translate(${room} ${room})">${under}${main}</g>`),
  }
}

// ─── Plates under words ──────────────────────────────────────────────────────────────────────────
/** The plate of a text layer drawn at w × h ("lines", "own" and "none" are not drawings). */
export function plateSvg(kind: PlateKind, w: number, h: number, fill: Fill, line: Edge, radius: number, u: number): string {
  const paint = fill.b === null ? fill.a : 'url(#g)'
  const op = fill.b === null && fill.oa < 100 ? ` fill-opacity="${fill.oa / 100}"` : ''
  const edge = line.w * 0.5 * u
  const stroke = edge > 0.2 ? ` stroke="${line.c}" stroke-width="${r1(edge)}"` : ''
  const defs = fill.b === null ? '' : `<defs>${gradient('g', fill, w, h)}</defs>`
  const m = edge / 2
  const shape = (d: string, extra = '') => svg(w, h, `${defs}<path d="${d}" fill="${paint}"${op}${stroke}${extra}/>`)
  const c = Math.min(w, h) / 2
  if (kind === 'pill') return shape(roundRect(m, m, w - 2 * m, h - 2 * m, h))
  if (kind === 'box') return shape(roundRect(m, m, w - 2 * m, h - 2 * m, (radius / 100) * (Math.min(w, h) / 2)))
  if (kind === 'key') {
    // A key: a darker body under a raised face.
    const o = h * 0.1
    const r = (radius / 100) * (h / 2)
    const e = Math.max(edge, h * 0.035)
    const ink = edge > 0.2 ? line.c : '#0d0c0b'
    return svg(w, h, `${defs}<path d="${roundRect(0, o, w, h - o, r)}" fill="${ink}"/><path d="${roundRect(e / 2, e / 2, w - e, h - o - e / 2, r)}" fill="${paint}"${op} stroke="${ink}" stroke-width="${r1(e)}"/>`)
  }
  if (kind === 'underline') { const t = Math.max(3, h * 0.06); return svg(w, h, `${defs}<path d="M0 ${r1(h - t / 2)}Q${r1(w * 0.3)} ${r1(h - t * 1.3)} ${r1(w)} ${r1(h - t * 0.8)}" fill="none" stroke="${paint}"${op.replace('fill', 'stroke')} stroke-width="${r1(t)}" stroke-linecap="round"/>`) }
  if (kind === 'torn') return svg(w, h, `${defs}<path fill="#fff" fill-opacity=".92" d="${tornPath(w, h, h * 0.05)}"/><path fill="${paint}"${op} d="${tornPath(w, h, h * 0.09)}"/>`)
  if (kind === 'ribbon') { const n = Math.min(h * 0.32, w * 0.08); return shape(P([[0, 0], [w, 0], [w - n, h / 2], [w, h], [0, h], [n, h / 2]])) }
  if (kind === 'brush') return shape(brushPath(w, h))
  if (kind === 'circle') return shape(`M${r1(m)} ${r1(h / 2)}a${r1(w / 2 - m)} ${r1(h / 2 - m)} 0 1 1 ${r1(w - 2 * m)} 0a${r1(w / 2 - m)} ${r1(h / 2 - m)} 0 1 1 ${r1(2 * m - w)} 0Z`)
  if (kind === 'seal') return shape(P(around(36, w - 2 * m, h - 2 * m, (i) => (i % 2 ? 0.87 : 1)).map(([x, y]) => [x + m, y + m])), ' stroke-linejoin="round"')
  if (kind === 'tag') {
    const t = h * 0.42
    const r = c * 0.13
    return shape(`${P([[m, h / 2], [t, m], [w - m, m], [w - m, h - m], [t, h - m]])}M${r1(t - r)} ${r1(h / 2)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`, ' fill-rule="evenodd"')
  }
  return svg(w, h, '')
}

// ─── Frames ──────────────────────────────────────────────────────────────────────────────────────
/** How far a frame reaches into the picture, as a share of the width: [side, top, bottom]. */
export const FRAME_INSET: Record<FrameKind, [number, number, number]> = {
  line: [0.045, 0.045, 0.045], double: [0.06, 0.06, 0.06], dashed: [0.045, 0.045, 0.045], corners: [0.05, 0.05, 0.05], round: [0.04, 0.04, 0.04], arch: [0.045, 0.045, 0.045],
  polaroid: [0.05, 0.05, 0.2], film: [0.09, 0, 0], stamp: [0.055, 0.055, 0.055], own: [0.1, 0.1, 0.1],
}

export function frameSvg(kind: FrameKind, w: number, h: number, color: string, thick = 100): string {
  const u = (w / 1080) * (thick / 100)
  if (kind === 'line') return svg(w, h, `<rect x="${r1(32 * u)}" y="${r1(32 * u)}" width="${r1(w - 64 * u)}" height="${r1(h - 64 * u)}" fill="none" stroke="${color}" stroke-width="${r1(7 * u)}"/>`)
  if (kind === 'double') {
    return svg(w, h, `<rect x="${r1(26 * u)}" y="${r1(26 * u)}" width="${r1(w - 52 * u)}" height="${r1(h - 52 * u)}" fill="none" stroke="${color}" stroke-width="${r1(12 * u)}"/><rect x="${r1(50 * u)}" y="${r1(50 * u)}" width="${r1(w - 100 * u)}" height="${r1(h - 100 * u)}" fill="none" stroke="${color}" stroke-width="${r1(3 * u)}"/>`)
  }
  if (kind === 'corners') {
    const m = 38 * u
    const l = 150 * u
    const c = (x: number, y: number, sx: number, sy: number) => `<path d="M${r1(x)} ${r1(y + sy * l)}V${r1(y)}H${r1(x + sx * l)}"/>`
    return svg(w, h, `<g fill="none" stroke="${color}" stroke-width="${r1(12 * u)}" stroke-linecap="square">${c(m, m, 1, 1)}${c(w - m, m, -1, 1)}${c(m, h - m, 1, -1)}${c(w - m, h - m, -1, -1)}</g>`)
  }
  if (kind === 'polaroid') {
    const [s, t, b] = FRAME_INSET.polaroid.map((n) => (n * thick) / 100)
    const x = s * w
    const y = t * w
    const iw = w - 2 * x
    const ih = h - y - b * w
    return svg(w, h, `<path fill="${color}" fill-rule="evenodd" d="M0 0H${r1(w)}V${r1(h)}H0ZM${r1(x)} ${r1(y)}V${r1(y + ih)}H${r1(x + iw)}V${r1(y)}Z"/><rect x="${r1(x)}" y="${r1(y)}" width="${r1(iw)}" height="${r1(ih)}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="${r1(3 * u)}"/>`)
  }
  if (kind === 'film') {
    const bw = 84 * u
    const hole = 34 * u
    const step = 78 * u
    const n = Math.floor(h / step)
    const off = (h - (n - 1) * step - hole * 1.2) / 2
    let holes = ''
    for (let i = 0; i < n; i++) {
      for (const x of [(bw - hole) / 2, w - bw + (bw - hole) / 2]) {
        const y = off + i * step
        holes += `M${r1(x)} ${r1(y)}v${r1(hole * 1.2)}h${r1(hole)}v${r1(-hole * 1.2)}z`
      }
    }
    return svg(w, h, `<path fill="${color}" fill-rule="evenodd" d="M0 0H${r1(bw)}V${r1(h)}H0ZM${r1(w - bw)} 0H${r1(w)}V${r1(h)}H${r1(w - bw)}Z${holes}"/>`)
  }
  if (kind === 'round') {
    const m = 40 * u
    const r = 90 * u
    return svg(w, h, `<path fill="${color}" fill-rule="evenodd" d="M0 0H${r1(w)}V${r1(h)}H0Z${roundRect(m, m, w - 2 * m, h - 2 * m, r)}"/>`)
  }
  if (kind === 'dashed') return svg(w, h, `<rect x="${r1(34 * u)}" y="${r1(34 * u)}" width="${r1(w - 68 * u)}" height="${r1(h - 68 * u)}" rx="${r1(26 * u)}" fill="none" stroke="${color}" stroke-width="${r1(9 * u)}" stroke-linecap="round" stroke-dasharray="${r1(34 * u)} ${r1(26 * u)}"/>`)
  if (kind === 'arch') {
    const m = 44 * u
    const r = (w - 2 * m) / 2
    return svg(w, h, `<path fill="${color}" fill-rule="evenodd" d="M0 0H${r1(w)}V${r1(h)}H0ZM${r1(m)} ${r1(h - m)}V${r1(m + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(w - m)} ${r1(m + r)}V${r1(h - m)}Z"/>`)
  }
  if (kind === 'stamp') {
    // A paper border whose inner edge is scalloped like a postage stamp.
    const m = 40 * u
    const nx = Math.round((w - 2 * m) / (44 * u))
    const ny = Math.round((h - 2 * m) / (44 * u))
    const sx = (w - 2 * m) / nx
    const sy = (h - 2 * m) / ny
    let d = `M${r1(m)} ${r1(m)}`
    for (let i = 0; i < ny; i++) d += `a${r1(sy / 2)} ${r1(sy / 2)} 0 0 0 0 ${r1(sy)}`
    for (let i = 0; i < nx; i++) d += `a${r1(sx / 2)} ${r1(sx / 2)} 0 0 0 ${r1(sx)} 0`
    for (let i = 0; i < ny; i++) d += `a${r1(sy / 2)} ${r1(sy / 2)} 0 0 0 0 ${r1(-sy)}`
    for (let i = 0; i < nx; i++) d += `a${r1(sx / 2)} ${r1(sx / 2)} 0 0 0 ${r1(-sx)} 0`
    return svg(w, h, `<path fill="${color}" fill-rule="evenodd" d="M0 0H${r1(w)}V${r1(h)}H0Z${d}Z"/>`)
  }
  return svg(w, h, '')
}

