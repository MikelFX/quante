// Content Creator — the built-in graphics of a design kit as SVG text: frames, headline plates,
// badges and buttons. Pure and deterministic (the same shape in the browser preview and in the picture
// burned on the server). Original shapes only. Colours come in as cleaned hex values.

export const FRAMES = ['none', 'line', 'double', 'corners', 'polaroid', 'film', 'stamp', 'own'] as const
export type FrameKind = (typeof FRAMES)[number]
export const BADGES = ['none', 'circle', 'seal', 'tag', 'own'] as const
export type BadgeKind = (typeof BADGES)[number]
export const BUTTONS = ['none', 'pill', 'box', 'line', 'own'] as const
export type ButtonKind = (typeof BUTTONS)[number]
export type PlateKind = 'torn' | 'ribbon' | 'brush'

const r1 = (n: number) => Math.round(n * 10) / 10
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 ${r1(w)} ${r1(h)}">${body}</svg>`

/** Small seeded noise in −1…1: the same edge every time. */
function noise(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return (s / 0xffffffff) * 2 - 1
  }
}

/** How far a frame reaches into the picture, as a share of the width: [side, top, bottom]. */
export const FRAME_INSET: Record<FrameKind, [number, number, number]> = {
  none: [0, 0, 0], line: [0.045, 0.045, 0.045], double: [0.06, 0.06, 0.06], corners: [0.05, 0.05, 0.05],
  polaroid: [0.05, 0.05, 0.2], film: [0.09, 0, 0], stamp: [0.055, 0.055, 0.055], own: [0.1, 0.1, 0.1],
}

export function frameSvg(kind: FrameKind, w: number, h: number, color: string): string {
  const u = w / 1080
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
    const [s, t, b] = FRAME_INSET.polaroid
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

export function plateSvg(kind: PlateKind, w: number, h: number, color: string): string {
  if (kind === 'torn') {
    const rnd = noise(Math.round(w * 7 + h))
    const edge = (y: number, dir: 1 | -1) => {
      const n = Math.max(8, Math.round(w / 16))
      const pts: string[] = []
      for (let i = 0; i <= n; i++) {
        const k = dir === 1 ? i : n - i
        pts.push(`${r1((k / n) * w)} ${r1(y + Math.sin(k * 0.55 + y) * h * 0.018 + rnd() * h * 0.03)}`)
      }
      return pts.join('L')
    }
    return svg(w, h, `<path fill="#fff" fill-opacity=".92" d="M${edge(h * 0.05, 1)}L${edge(h * 0.95, -1)}Z"/><path fill="${color}" d="M${edge(h * 0.09, 1)}L${edge(h * 0.91, -1)}Z"/>`)
  }
  if (kind === 'ribbon') {
    const n = Math.min(h * 0.32, w * 0.08)
    return svg(w, h, `<path fill="${color}" d="M0 0H${r1(w)}L${r1(w - n)} ${r1(h / 2)}L${r1(w)} ${r1(h)}H0L${r1(n)} ${r1(h / 2)}Z"/>`)
  }
  // brush: one broad stroke with dry ends
  const rnd = noise(Math.round(w + h * 3))
  let d = ''
  const rows = 9
  for (let i = 0; i < rows; i++) {
    const y0 = (i / rows) * h
    const a = Math.abs(rnd()) * w * 0.05
    const b = w - Math.abs(rnd()) * w * 0.06
    d += `M${r1(a)} ${r1(y0)}Q${r1(w / 2)} ${r1(y0 + rnd() * h * 0.04)} ${r1(b)} ${r1(y0)}V${r1(y0 + h / rows + 1)}H${r1(a + w * 0.012)}Z`
  }
  return svg(w, h, `<path fill="${color}" d="${d}"/>`)
}

export function badgeSvg(kind: BadgeKind, s: number, color: string): string {
  const c = s / 2
  if (kind === 'circle') return svg(s, s, `<circle cx="${r1(c)}" cy="${r1(c)}" r="${r1(c)}" fill="${color}"/>`)
  if (kind === 'seal') {
    const n = 18
    let d = ''
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2
      const r = i % 2 ? c * 0.86 : c
      d += `${i ? 'L' : 'M'}${r1(c + Math.cos(a) * r)} ${r1(c + Math.sin(a) * r)}`
    }
    return svg(s, s, `<path d="${d}Z" fill="${color}" stroke="${color}" stroke-width="${r1(s * 0.02)}" stroke-linejoin="round"/>`)
  }
  if (kind === 'tag') {
    const h = s * 0.56
    const y = (s - h) / 2
    return svg(s, s, `<path fill="${color}" fill-rule="evenodd" d="M0 ${r1(s / 2)}L${r1(h * 0.42)} ${r1(y)}H${r1(s)}V${r1(y + h)}H${r1(h * 0.42)}ZM${r1(h * 0.42)} ${r1(s / 2)}m${r1(-s * 0.035)} 0a${r1(s * 0.035)} ${r1(s * 0.035)} 0 1 0 ${r1(s * 0.07)} 0a${r1(s * 0.035)} ${r1(s * 0.035)} 0 1 0 ${r1(-s * 0.07)} 0Z"/>`)
  }
  return svg(s, s, '')
}

export function buttonSvg(kind: ButtonKind, w: number, h: number, color: string): string {
  if (kind === 'pill') return svg(w, h, `<rect width="${r1(w)}" height="${r1(h)}" rx="${r1(h / 2)}" fill="${color}"/>`)
  if (kind === 'box') {
    const o = h * 0.09
    return svg(w, h, `<rect x="${r1(o)}" y="${r1(o)}" width="${r1(w - o)}" height="${r1(h - o)}" rx="${r1(h * 0.12)}" fill="#0d0c0b"/><rect x="${r1(o * 0.2)}" y="${r1(o * 0.2)}" width="${r1(w - o * 1.4)}" height="${r1(h - o * 1.4)}" rx="${r1(h * 0.12)}" fill="${color}" stroke="#0d0c0b" stroke-width="${r1(o * 0.4)}"/>`)
  }
  if (kind === 'line') return svg(w, h, `<path d="M0 ${r1(h * 0.9)}H${r1(w)}" stroke="${color}" stroke-width="${r1(h * 0.08)}"/>`)
  return svg(w, h, '')
}

export const svgUri = (s: string) => `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa(s) : Buffer.from(s).toString('base64')}`
