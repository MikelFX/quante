// Qads liquid look — from the page's own text to the liquid field. The headings stay real text in
// the DOM (search engines, screen readers, selection, no-WebGL fallback); here their glyphs are
// read back from the layout, one rectangle per character, and drawn into a mask at exactly those
// places, so the liquid sits where the browser set the type — whatever the wrapping, kerning or
// letter-spacing. Browser only.

import { composeField, fieldScale, inkSpans, surfaceSigma, wideSigma, type FieldLayer } from './field'
import type { LineBox } from './motion'

export interface Pad { l: number; r: number; t: number; b: number }
interface Glyph { ch: string; x: number; tint: boolean }
export interface Line extends LineBox {
  font: string
  text: string
  glyphs: Glyph[]
  /** > 1 = a rounder edge than the size alone would give. */
  soft: number
}
/** The stage's text in CSS px of its canvas box (the stage's own box plus the pad). */
export interface Layout { w: number; h: number; lines: Line[]; key: string }
export interface Raster { w: number; h: number; scale: number; data: Float32Array }

let probe: CanvasRenderingContext2D | null = null
function metrics(font: string) {
  if (!probe) probe = document.createElement('canvas').getContext('2d')!
  probe.font = font
  const m = probe.measureText('H')
  const asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent * 1.28
  const desc = m.fontBoundingBoxDescent || m.actualBoundingBoxAscent * 0.31
  return { asc, desc, cap: m.actualBoundingBoxAscent }
}

/** Reads every [data-liquid] element of the stage: its lines and where each character sits. */
export function measure(stage: HTMLElement, pad: Pad): Layout | null {
  const box = stage.getBoundingClientRect()
  if (box.width < 4 || box.height < 4) return null
  const ox = box.left - pad.l, oy = box.top - pad.t
  const lines: Line[] = []
  const range = document.createRange()
  for (const el of stage.querySelectorAll<HTMLElement>('[data-liquid]')) {
    const cs = getComputedStyle(el)
    const size = parseFloat(cs.fontSize)
    if (!(size > 4) || cs.display === 'none' || cs.visibility === 'hidden') continue
    const font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`
    const upper = cs.textTransform === 'uppercase'
    const { asc, desc, cap } = metrics(font)
    const shear = Number(el.dataset.liquidShear) || 0
    const soft = Number(el.dataset.liquidSoft) || 1
    const own: Line[] = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const em = node.parentElement?.closest('em')
      const tint = !!em && el.contains(em)
      const text = node.data
      for (let i = 0; i < text.length;) {
        const len = (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1
        const raw = text.slice(i, i + len)
        range.setStart(node, i)
        range.setEnd(node, i + len)
        i += len
        if (/\s/.test(raw)) continue
        const r = range.getClientRects()[0]
        if (!r || r.width <= 0) continue
        const base = r.top - oy + r.height * (asc / (asc + desc))
        let line = own.find((l) => Math.abs(l.base - base) < 2)
        if (!line) {
          line = { font, text: '', glyphs: [], soft, shear, size, cap, base, x0: Infinity, x1: -Infinity, spans: [] }
          own.push(line)
        }
        const ch = upper ? raw.toUpperCase() : raw
        line.glyphs.push({ ch, x: r.left - ox, tint })
        line.text += ch
        line.x0 = Math.min(line.x0, r.left - ox)
        line.x1 = Math.max(line.x1, r.right - ox)
      }
    }
    lines.push(...own)
  }
  if (!lines.length) return null
  lines.sort((a, b) => a.base - b.base)
  const w = box.width + pad.l + pad.r, h = box.height + pad.t + pad.b
  const key = `${w.toFixed(1)}x${h.toFixed(1)}|` + lines.map((l) => `${l.text}@${l.x0.toFixed(1)},${l.base.toFixed(1)},${l.size}`).join('|')
  return { w, h, lines, key }
}

/** Draws the lines into masks and blurs them into the field texture. Fills in each line's `spans`. */
export function rasterize(layout: Layout, maxDim = 2048): Raster {
  const minSigma = Math.min(...layout.lines.map((l) => surfaceSigma(l.size, l.soft)))
  const scale = fieldScale(minSigma, layout.w, layout.h, maxDim)
  const W = Math.max(8, Math.ceil(layout.w * scale)), H = Math.max(8, Math.ceil(layout.h * scale))
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  const layers: FieldLayer[] = []
  for (const line of layout.lines) {
    const wide = wideSigma(line.size, line.soft)
    const reach = wide * 3.2 + 2
    // caps with their accents above, descenders (Q's tail, commas) below
    const y0 = Math.max(0, Math.floor((line.base - line.cap * 1.34 - reach) * scale))
    const y1 = Math.min(H, Math.ceil((line.base + line.size * 0.27 + reach) * scale))
    const rows = y1 - y0
    if (rows <= 0) continue
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, W, H)
    // lean about the baseline: x' = x + shear · (base − y)
    ctx.setTransform(scale, 0, -line.shear * scale, scale, line.shear * line.base * scale, 0)
    ctx.font = line.font
    ctx.textBaseline = 'alphabetic'
    let tinted = false
    for (const g of line.glyphs) {
      // red = liquid, red + green = tinted liquid
      ctx.fillStyle = g.tint ? 'rgb(255,255,0)' : 'rgb(255,0,0)'
      tinted = tinted || g.tint
      ctx.fillText(g.ch, g.x, line.base)
    }
    const img = ctx.getImageData(0, y0, W, rows).data
    const mask = new Float32Array(W * rows)
    const tint = tinted ? new Float32Array(W * rows) : null
    for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
      const a = img[j + 3] / 255
      mask[i] = a
      if (tint) tint[i] = a * (img[j + 1] / 255)
    }
    const row = Math.min(rows - 1, Math.max(0, Math.round((line.base - 1.5) * scale) - y0))
    line.spans = inkSpans(mask, W, row).map(([a, b]) => [a / scale, b / scale] as [number, number])
    layers.push({ mask, tint, sigma: surfaceSigma(line.size, line.soft) * scale, wide: wide * scale, y0, rows })
  }
  return { w: W, h: H, scale, data: composeField(layers, W, H) }
}
