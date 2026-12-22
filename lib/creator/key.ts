// Content Creator — cutting a drawn graphic out of its plain background. Pure: raw RGBA pixels in and
// out (ffmpeg decodes and encodes, assets.ts). The image model cannot draw transparency, so it is
// asked for one flat colour that the design does not use; everything of that colour becomes
// see-through, edges get a soft alpha and lose the colour cast.
// Tested in __tests__/creator-kit.test.mjs.
import { contrast, inkOn } from './kit.ts'

export interface Pixels { data: Uint8Array; w: number; h: number }
type Rgb = [number, number, number]

/** Flat colours a background can be asked for in; the one farthest from the design's colours wins. */
const KEYS: { hex: string; name: string }[] = [
  { hex: '#00ff00', name: 'pure bright green' }, { hex: '#ff00ff', name: 'pure bright magenta' }, { hex: '#00ffff', name: 'pure bright cyan' },
]
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
export const hexOf = (c: Rgb) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')

// Colour without brightness (Cb, Cr) decides; brightness counts a little, so a shaded patch of the
// background still goes.
const dist = (r: number, g: number, b: number, k: Rgb) => {
  const dr = r - k[0]; const dg = g - k[1]; const db = b - k[2]
  const y = 0.2126 * dr + 0.7152 * dg + 0.0722 * db
  const cb = (db - y) / 1.8556; const cr = (dr - y) / 1.5748
  return Math.sqrt(cb * cb + cr * cr + 0.12 * y * y)
}

export function keyFor(colors: string[]): { hex: string; name: string } {
  const score = (k: string) => Math.min(...(colors.length ? colors : ['#ffffff']).map((c) => { const [r, g, b] = rgbOf(c); return dist(r, g, b, rgbOf(k)) }))
  return [...KEYS].sort((a, b) => score(b.hex) - score(a.hex))[0]
}

/** The colour around the picture and how much of the edge really has it (0–1). */
export function borderColor(p: Pixels): { color: Rgb; share: number } {
  const px: number[] = []
  const step = Math.max(1, Math.floor((p.w + p.h) / 400))
  for (let x = 0; x < p.w; x += step) px.push(x, (p.h - 1) * p.w + x)
  for (let y = 0; y < p.h; y += step) px.push(y * p.w, y * p.w + p.w - 1)
  return plain(p, px)
}

/** The same for the middle of a frame. */
export function centreColor(p: Pixels): { color: Rgb; share: number } {
  const px: number[] = []
  const step = Math.max(1, Math.floor((p.w + p.h) / 200))
  for (let y = Math.floor(p.h * 0.25); y < p.h * 0.75; y += step) for (let x = Math.floor(p.w * 0.25); x < p.w * 0.75; x += step) px.push(y * p.w + x)
  return plain(p, px)
}

function plain(p: Pixels, px: number[]): { color: Rgb; share: number } {
  const ch = (c: number) => px.map((i) => p.data[i * 4 + c]).sort((a, b) => a - b)[Math.floor(px.length / 2)]
  const color: Rgb = [ch(0), ch(1), ch(2)]
  const far = toKey(color)
  const near = px.filter((i) => p.data[i * 4 + 3] > 200 && far(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]) < NEAR).length
  return { color, share: near / px.length }
}

/** Is any of it already see-through? */
export function hasAlpha(p: Pixels): boolean {
  let n = 0
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] < 128) n++
  return n > p.w * p.h * 0.01
}

/** Distance from the background colour. A strong colour also covers its own shades (a soft shadow the
 *  model painted on it); a neutral one (white behind a logo) counts brightness in full. */
function toKey(key: Rgb): (r: number, g: number, b: number) => number {
  const y = 0.2126 * key[0] + 0.7152 * key[1] + 0.0722 * key[2]
  const chroma = Math.hypot((key[2] - y) / 1.8556, (key[0] - y) / 1.5748)
  if (chroma < 40) return (r, g, b) => Math.hypot(r - key[0], g - key[1], b - key[2]) / 1.2
  const kk = key[0] * key[0] + key[1] * key[1] + key[2] * key[2]
  return (r, g, b) => {
    const s = Math.min(1.15, Math.max(0.3, (r * key[0] + g * key[1] + b * key[2]) / kk))
    return dist(r, g, b, [key[0] * s, key[1] * s, key[2] * s])
  }
}

const NEAR = 22
const REACH = 2

/**
 * Makes the background colour see-through. A pixel next to the background is a mix of both: its share
 * is read against the strongest colour beside it, and the background's part is taken out of it, so no
 * coloured line stays around the graphic.
 */
export function keyOut(p: Pixels, key: Rgb): Pixels {
  const { w, h, data } = p
  const far = toKey(key)
  const d = new Float32Array(w * h)
  for (let i = 0, j = 0; j < d.length; i += 4, j++) d[j] = data[i + 3] < 8 ? 0 : far(data[i], data[i + 1], data[i + 2])
  const out = new Uint8Array(data)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x
    const i = j * 4
    if (d[j] < NEAR) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; continue }
    let edge = false
    let top = d[j]
    for (let yy = Math.max(0, y - REACH); yy <= Math.min(h - 1, y + REACH); yy++) for (let xx = Math.max(0, x - REACH); xx <= Math.min(w - 1, x + REACH); xx++) {
      const v = d[yy * w + xx]
      if (v < NEAR) edge = true
      else if (v > top) top = v
    }
    if (!edge) continue
    const a = d[j] / top
    if (a > 0.94) continue
    for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round((data[i + c] - (1 - a) * key[c]) / a)))
    out[i + 3] = Math.round(data[i + 3] * a)
  }
  return { w, h, data: out }
}

/** The part that is not see-through, with a little air; null when nothing is left. */
export function bounds(p: Pixels, pad = 0.01): { x: number; y: number; w: number; h: number } | null {
  let x0 = p.w; let y0 = p.h; let x1 = -1; let y1 = -1
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.data[(y * p.w + x) * 4 + 3] > 24) {
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  if (x1 < x0) return null
  const m = Math.round(Math.max(p.w, p.h) * pad)
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(p.w - 1, x1 + m); y1 = Math.min(p.h - 1, y1 + m)
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

export function crop(p: Pixels, b: { x: number; y: number; w: number; h: number }): Pixels {
  const data = new Uint8Array(b.w * b.h * 4)
  for (let y = 0; y < b.h; y++) data.set(p.data.subarray(((b.y + y) * p.w + b.x) * 4, ((b.y + y) * p.w + b.x + b.w) * 4), y * b.w * 4)
  return { data, w: b.w, h: b.h }
}

/** How much of the picture's middle is see-through (a frame must be open there). */
export function openMiddle(p: Pixels): number {
  let n = 0; let all = 0
  for (let y = Math.floor(p.h * 0.3); y < p.h * 0.7; y++) for (let x = Math.floor(p.w * 0.3); x < p.w * 0.7; x++) { all++; if (p.data[(y * p.w + x) * 4 + 3] < 40) n++ }
  return all ? n / all : 0
}

/** The colour of words that reads on the middle of a graphic: one of the design's own when it can. */
export function inkFor(p: Pixels, colors: string[] = []): string {
  let r = 0; let g = 0; let b = 0; let n = 0
  for (let y = Math.floor(p.h * 0.3); y < p.h * 0.7; y++) for (let x = Math.floor(p.w * 0.2); x < p.w * 0.8; x++) {
    const i = (y * p.w + x) * 4
    if (p.data[i + 3] < 128) continue
    r += p.data[i]; g += p.data[i + 1]; b += p.data[i + 2]; n++
  }
  if (!n) return '#0d0c0b'
  const mid = hexOf([r / n, g / n, b / n])
  const own = colors.filter((c) => contrast(c, mid) >= 5).sort((x, y) => contrast(y, mid) - contrast(x, mid))[0]
  return own ?? inkOn(mid)
}
