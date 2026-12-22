// Content Creator — turns a design and the words of one piece into drawn layers with their places and
// times on a format. Pure, and the only place that decides where anything sits: the live preview, the
// editor's canvas and the finished file all draw what comes out of here.
import type { FontMetrics } from './font-metrics.ts'
import {
  TEXT, colorOf, fontRef, libraryFont, pictureOf, type Anim, type ArtLayer, type Box, type DesignKit, type ImageLayer, type KitAsset, type KitAssets, type Layer, type Line, type Paint, type Shadow, type ShapeLayer, type TextLayer, type TextRole,
} from './kit.ts'
import { artSvg, depthOf, frameSvg, plateSvg, shapeSvg, shadeRoom, type Fill, type Shade } from './kit-svg.ts'
import { STOCK } from './stock.ts'
import { fit, widthOf, type Fitted, type OverlayText } from './kit-text.ts'

export type KitNode =
  | { t: 'svg'; svg: string; x: number; y: number; w: number; h: number }
  /** `clip` = the window the picture is seen through (a drawn frame is three strips of itself). */
  | { t: 'img'; asset: string; x: number; y: number; w: number; h: number; clip?: { x: number; y: number; w: number; h: number }; cover?: boolean; motion?: boolean; flip?: boolean; round?: { r: number; edge: number; c: string; shadow?: string }; fx?: ImageFx }
  | { t: 'rect'; x: number; y: number; w: number; h: number; color: string; r: number }
  | { t: 'text'; text: string; font: string; size: number; lh: number; color: string; x: number; y: number; w: number; align: 'left' | 'center' | 'right'; gap?: number; grad?: string; stroke?: { w: number; color: string }; shadow?: string; turn?: number }

/** What is drawn around a picture that has no background: it follows the picture's own outline. */
export interface ImageFx { tint?: string; edge?: { w: number; c: string }; shade?: { c: string; blur: number; dy: number; a: number; glow?: boolean } }

export interface KitLayer {
  id: string
  /** The design's layer this came from (one layer can show several headlines, words or lines). */
  src: string
  /** Where it sits on the format's canvas (px) before it is turned by `r` around its middle. */
  x: number; y: number; w: number; h: number; r: number
  /** The box it was placed by (words under other words move with them), for the editor's handles. */
  box: Rect
  /** Opacity 0–1. */
  o: number
  /** Seconds; end 0 = until the end (and always for photos). */
  start: number; end: number
  anim: Anim
  steps?: number[]
  nodes: KitNode[]
  /** The words this layer shows, for the check of the finished piece. */
  words?: string
}
export interface KitCanvas { width: number; height: number; safe: { top: number; bottom: number; side: number } }

const r2 = (n: number) => Math.round(n * 100) / 100
const rad = (d: number) => (d * Math.PI) / 180
/** Room around drawn words, so that shadows, tails and swashes are never cut off. */
const PAD = 30

// ─── Places ──────────────────────────────────────────────────────────────────────────────────────
export const TALL_SAFE = { top: 0.1, bottom: 0.22 }
export const POST_SAFE = { top: 0.05, bottom: 0.05 }
const TALL_RATIO = 1920 / 1080
const POST_RATIO = 1350 / 1080

/** The place on 4:5 worked out from the one on 9:16: the readable part maps onto the readable part. */
export function postBox(b: Box, kind: Layer['kind']): Box {
  if (b.w >= 99 && b.h >= 170) return { ...b, y: 50, h: Math.max(POST_RATIO * 100 + 1, (b.h * POST_RATIO) / TALL_RATIO) }
  const map = (y: number) => {
    const [t0, t1] = [TALL_SAFE.top * 100, (1 - TALL_SAFE.bottom) * 100]
    const [p0, p1] = [POST_SAFE.top * 100, (1 - POST_SAFE.bottom) * 100]
    return y < t0 ? (y / t0) * p0 : y > t1 ? p1 + ((y - t1) / (100 - t1)) * (100 - p1) : p0 + ((y - t0) / (t1 - t0)) * (p1 - p0)
  }
  const k = ((1 - POST_SAFE.top - POST_SAFE.bottom) * POST_RATIO) / ((1 - TALL_SAFE.top - TALL_SAFE.bottom) * TALL_RATIO)
  return { ...b, y: r2(map(b.y)), h: r2(b.h * k), ...(kind === 'text' || b.w >= 99 ? {} : { w: r2(b.w * k) }) }
}
/** The other way: a thing placed on 4:5 first gets its place on 9:16. */
export function tallBox(b: Box, kind: Layer['kind']): Box {
  const [t0, t1] = [TALL_SAFE.top * 100, (1 - TALL_SAFE.bottom) * 100]
  const [p0, p1] = [POST_SAFE.top * 100, (1 - POST_SAFE.bottom) * 100]
  const y = b.y < p0 ? (b.y / p0) * t0 : b.y > p1 ? t1 + ((b.y - p1) / (100 - p1)) * (100 - t1) : t0 + ((b.y - p0) / (p1 - p0)) * (t1 - t0)
  const k = ((1 - POST_SAFE.top - POST_SAFE.bottom) * POST_RATIO) / ((1 - TALL_SAFE.top - TALL_SAFE.bottom) * TALL_RATIO)
  return { ...b, y: r2(y), h: r2(b.h / k), ...(kind === 'text' || b.w >= 99 ? {} : { w: r2(b.w / k) }) }
}
export const isTall = (cv: { width: number; height: number }) => cv.height / cv.width > 1.5
export const boxFor = (l: Layer, tall: boolean): Box => (tall ? l.tall : l.post ?? postBox(l.tall, l.kind))
export interface Rect { x: number; y: number; w: number; h: number; r: number }
/** A box in px of the format. */
export const rectOf = (b: Box, cv: { width: number; height: number }): Rect => {
  const [w, h] = [(b.w / 100) * cv.width, (b.h / 100) * cv.width]
  return { x: (b.x / 100) * cv.width - w / 2, y: (b.y / 100) * cv.height - h / 2, w, h, r: b.r }
}
export const boxFrom = (q: Rect, cv: { width: number; height: number }): Box => ({ x: r2(((q.x + q.w / 2) / cv.width) * 100), y: r2(((q.y + q.h / 2) / cv.height) * 100), w: r2((q.w / cv.width) * 100), h: r2((q.h / cv.width) * 100), r: r2(q.r) })

/** A part of a turned box as a layer of its own: same picture, turned around the part's own middle. */
function part(b: Rect, x: number, y: number, w: number, h: number): Rect {
  if (!b.r) return { x: r2(b.x + x), y: r2(b.y + y), w: r2(w), h: r2(h), r: 0 }
  const [dx, dy] = [x + w / 2 - b.w / 2, y + h / 2 - b.h / 2]
  const [c, s] = [Math.cos(rad(b.r)), Math.sin(rad(b.r))]
  return { x: r2(b.x + b.w / 2 + dx * c - dy * s - w / 2), y: r2(b.y + b.h / 2 + dx * s + dy * c - h / 2), w: r2(w), h: r2(h), r: b.r }
}

// ─── Time ────────────────────────────────────────────────────────────────────────────────────────
export function spanAt(t: Layer['time'], S: number): { start: number; end: number } {
  const start = Math.min(Math.max(0, t.a === 'end' ? S - t.s : t.s), S)
  const end = Math.min(Math.max(0, t.b === 'end' ? S - t.e : t.e), S)
  return { start: r2(start), end: r2(end) }
}

// ─── Text ────────────────────────────────────────────────────────────────────────────────────────
/** The font of a reference: the library, the owner's upload, or the default. */
export function fontOf(ref: string, assets: KitAssets): { id: string; m: FontMetrics } {
  const lib = libraryFont(ref)
  if (lib) return { id: lib.id, m: lib.m }
  const own = assets[ref]
  if (own?.slot === 'font' && own.font) return { id: ref, m: own.font }
  const d = libraryFont(TEXT.font) as NonNullable<ReturnType<typeof libraryFont>>
  return { id: d.id, m: d.m }
}

const rgba = (c: string, o: number) => (o >= 100 ? c : `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${o / 100})`)

/** Room between the words and the edge of their plate, in capitals: [side, top and bottom]. */
const PLATE_PAD: Record<string, [number, number]> = { box: [0.6, 0.62], lines: [0.42, 0.45], pill: [1.35, 0.95], key: [1.1, 0.95], underline: [0.05, 0.5], torn: [0.8, 1.05], ribbon: [1.5, 0.75], brush: [0.95, 0.85] }
/** Plates that fill their whole box: the share of it the words may take, and where their middle is. */
const PLATE_ROOM: Record<string, { w: number; h: number; x: number }> = { circle: { w: 0.74, h: 0.5, x: 0.5 }, seal: { w: 0.7, h: 0.48, x: 0.5 }, tag: { w: 0.6, h: 0.62, x: 0.59 }, own: { w: 0.7, h: 0.52, x: 0.5 } }

interface Piece { nodes: KitNode[]; x: number; y: number; w: number; h: number; steps?: number[]; words?: string; delay?: number; plate?: boolean }

const accentAt = (words: string[], mode: TextLayer['accent']['mode']) =>
  mode === 'first' ? 0 : mode === 'last' ? words.length - 1 : mode === 'longest' ? words.reduce((a, w, i) => (w.length > words[a].length ? i : a), 0) : -1

/** The words of a text layer inside its box (px from the box's corner), and the area they really take. */
function textPieces(l: TextLayer, text: string, bw: number, bh: number, u: number, hex: (c: string) => string, assets: KitAssets, split: 'none' | 'words' | 'lines'): { pieces: Piece[]; top: number; bottom: number } {
  const font = fontOf(l.font, assets)
  const own = l.plate.kind === 'own' && l.plate.asset ? assets[l.plate.asset] : undefined
  const kind = l.plate.kind === 'own' && !own ? 'none' : l.plate.kind
  const shown = l.upper ? text.toLocaleUpperCase() : text
  const room = PLATE_ROOM[kind]
  const padding = PLATE_PAD[kind]?.map((n) => (n * l.plate.pad) / 100) as [number, number] | undefined
  // The area the words may take: the box, or the free part of a plate that fills the box.
  let plate = { x: 0, y: 0, w: bw, h: bh }
  if (room) {
    const ratio = own ? own.w / own.h : kind === 'tag' ? Math.min(2.6, Math.max(1.4, bw / bh)) : 1
    const w = Math.min(bw, bh * ratio)
    const h = w / ratio
    const x = l.align === 'left' ? 0 : l.align === 'right' ? bw - w : (bw - w) / 2
    plate = { x, y: l.valign === 'top' ? 0 : l.valign === 'bottom' ? bh - h : (bh - h) / 2, w, h }
  }
  const inner = room ? { x: plate.x + plate.w * (room.x - room.w / 2), y: plate.y + (plate.h * (1 - room.h)) / 2, w: plate.w * room.w, h: plate.h * room.h } : { x: 0, y: 0, w: bw, h: bh }
  const cap = l.cap * u
  const angle = Math.abs(l.curve) >= 4 ? rad(l.curve * 3.5) : 0
  // A short word on a whole circle goes around as many times as it fits.
  const once = Math.abs(l.curve) >= 60 ? widthOf(shown, font.m, (cap * font.m.upm) / font.m.cap, (l.spacing / 100) * cap) + cap * 1.6 : 0
  const times = once ? Math.min(8, Math.max(1, Math.round((Math.min(Math.abs(angle), Math.PI * 1.96) * Math.max(cap, Math.min(inner.w, inner.h) / 2 - cap)) / once))) : 1
  const f = fit(times > 1 ? Array(times).fill(shown).join(' · ') : shown, font.m, { cap, w: angle ? 1e6 : inner.w, h: angle ? 1e6 : inner.h, rows: angle ? 1 : l.rows, upper: l.upper, spacing: l.spacing, line: l.line, pad: padding })
  const [px, py] = (padding ?? [0, 0]).map((n) => n * f.cap)
  const align = room ? 'center' : l.align
  const valign = room ? 'middle' : l.valign
  const tail = l.upper ? 0 : f.cap * 0.3
  const blockH = f.h + 2 * py + (padding || room ? 0 : tail)
  const ox = align === 'left' ? inner.x + px : align === 'right' ? inner.x + inner.w - px : inner.x + inner.w / 2
  const top = valign === 'top' ? inner.y : valign === 'bottom' ? inner.y + inner.h - blockH : inner.y + (inner.h - blockH) / 2
  const y0 = top + py
  const lineX = (i: number) => (align === 'left' ? ox : align === 'right' ? ox - f.widths[i] : ox - f.widths[i] / 2)

  const { m, id } = font
  const asc = (m.asc / m.upm) * f.size
  const lh = (m.asc + m.desc) / m.upm
  const edge = l.outline.w * f.cap * 0.004
  const fillA = hex(l.fill.a)
  const grad = l.fill.b !== null && !l.hollow ? `linear-gradient(${Math.round(l.fill.angle + 90) % 360}deg, ${rgba(fillA, l.fill.oa)}, ${rgba(hex(l.fill.b), l.fill.ob)})` : undefined
  const paintOf = (accent: boolean) => (accent ? rgba(hex(l.accent.c), 100) : rgba(fillA, l.fill.oa))
  const sh = l.shadow
  const shC = hex(sh.c)
  const word = f.lines.join(' ').split(' ')
  const accent = accentAt(word, l.accent.mode)

  /** One run of letters at x (px from the box's corner), its capitals starting at y; outline and shadow included. */
  const run = (text: string, x: number, y: number, w: number, on: boolean, turn?: number, ay = asc): KitNode[] => {
    const base = { t: 'text' as const, text, font: id, size: r2(f.size), lh, x: r2(x), y: r2(y - ay + f.cap), w: r2(w), align: 'left' as const, ...(f.gap ? { gap: r2(f.gap) } : {}), ...(turn ? { turn: r2(turn) } : {}) }
    const out: KitNode[] = []
    const color = paintOf(on)
    const hard = (dx: number, dy: number, extra: object = {}): KitNode => ({ ...base, x: r2(x + dx), y: r2(base.y + dy), color: shC, ...extra })
    const thick = edge > 0.2 ? { stroke: { w: r2(edge * 2), color: hex(l.outline.c) } } : {}
    if (l.hollow) {
      const lineW = Math.max(edge, f.cap * 0.02)
      const c = on ? hex(l.accent.c) : fillA
      if (sh.kind === 'glow') out.push({ ...base, color: '#00000001', stroke: { w: r2(lineW), color: shC }, shadow: `0px 0px ${r2(sh.size * 0.012 * f.cap)}px ${shC}` })
      if (sh.kind === 'hard' || sh.kind === 'block') out.push({ ...hard(sh.size * 0.003 * f.cap, sh.size * 0.003 * f.cap), color: '#00000001', stroke: { w: r2(lineW), color: shC } } as KitNode)
      out.push({ ...base, color: '#00000001', stroke: { w: r2(lineW), color: c } })
      return out
    }
    if (sh.kind === 'hard') { const d = sh.size * 0.003 * f.cap; out.push(hard(d, d, edge > 0.2 ? { stroke: { w: r2(edge * 2), color: shC } } : {})) }
    if (sh.kind === 'block') { const { d } = depthOf(sh, f.cap / 60); const n = Math.min(16, Math.max(3, Math.ceil(d / (f.cap * 0.035)))); for (let i = n; i > 0; i--) out.push(hard((d * i) / n, (d * i) / n, edge > 0.2 || n > 15 ? { stroke: { w: r2(Math.max(edge * 2, d / n)), color: shC } } : {})) }
    if (sh.kind === 'glow') for (const k of [0.022, 0.009]) out.push(hard(0, 0, { shadow: `0px 0px ${r2(sh.size * k * f.cap)}px ${shC}` }))
    if (edge > 0.2) out.push({ ...base, color: hex(l.outline.c), ...thick } as KitNode)
    if (sh.kind === 'soft') out.push(hard(0, 0, { color, shadow: `0px ${r2(f.cap * 0.05)}px ${r2(f.cap * (0.08 + sh.size * 0.006))}px ${rgba(shC, 25 + sh.size * 0.65)}` }))
    out.push({ ...base, color, ...(grad && !on ? { grad } : {}) })
    return out
  }

  // ── Words on an arc: every letter by itself, turned.
  if (angle) {
    const len = f.w + f.gap
    const a = Math.min(Math.abs(angle), Math.PI * 1.96)
    const radius = len / a
    // The arc's own rectangle around the circle's middle (letters stand on it, a capital high).
    const [ro, ri] = [radius + f.cap, radius]
    const halfW = a >= Math.PI ? ro : ro * Math.sin(a / 2)
    const lowest = Math.max(-ro, Math.min(-ri * Math.cos(a / 2), -ro * Math.cos(a / 2)))
    const arc = { w: 2 * halfW, h: (a >= Math.PI ? Math.max(-lowest, -ro * Math.cos(a / 2)) : -ri * Math.cos(a / 2)) + ro }
    const k = Math.min(1, inner.w / arc.w, inner.h / arc.h)
    if (k < 0.999) return textPieces({ ...l, cap: Math.max(6, (l.cap * k * f.cap) / cap) }, text, bw, bh, u, hex, assets, split === 'lines' ? 'none' : split)
    const up = angle > 0
    const cx = align === 'left' ? arc.w / 2 : align === 'right' ? bw - arc.w / 2 : bw / 2
    const yTop = valign === 'top' ? 0 : valign === 'bottom' ? bh - arc.h : (bh - arc.h) / 2
    const cy = up ? yTop + ro : yTop + arc.h - ro
    const nodes: KitNode[] = []
    let at = 0
    let wi = 0
    const lineH = lh * f.size
    for (const ch of f.lines[0]) {
      const cw = widthOf(ch, m, f.size)
      if (ch === ' ') wi++
      else {
        const th = (at + cw / 2) / radius - a / 2
        // The middle of the letter's line box, measured along the radius from the baseline.
        const rise = asc - lineH / 2
        const rr = up ? radius + rise : radius + f.cap - rise
        const gx = cx + (up ? Math.sin(th) : Math.sin(th)) * rr
        const gy = cy + (up ? -Math.cos(th) : Math.cos(th)) * rr
        nodes.push(...run(ch, gx - cw / 2, gy - lineH / 2 + asc - f.cap, cw, wi === accent, ((up ? th : -th) * 180) / Math.PI))
      }
      at += cw + f.gap
    }
    return { pieces: [{ nodes, x: 0, y: 0, w: bw, h: bh, words: text }], top: yTop, bottom: yTop + arc.h }
  }

  // ── The plate.
  const plates: KitNode[] = []
  const fill = (p: Paint): Fill => ({ ...p, a: hex(p.a), b: p.b === null ? null : hex(p.b) })
  const line = (e: Line) => ({ w: e.w, c: hex(e.c) })
  if (own) plates.push({ t: 'img', asset: own.id, x: r2(plate.x), y: r2(plate.y), w: r2(plate.w), h: r2(plate.h) })
  else if (kind === 'lines') {
    const h = Math.max(f.pitch + 1, f.cap * (1 + 2 * (padding as [number, number])[1]))
    f.lines.forEach((_, i) => plates.push({ t: 'svg', svg: plateSvg('box', f.widths[i] + 2 * px, h, fill(l.plate.fill), line(l.plate.line), l.plate.radius, u), x: r2(lineX(i) - px), y: r2(y0 + i * f.pitch - (h - f.cap) / 2), w: r2(f.widths[i] + 2 * px), h: r2(h) }))
  } else if (kind !== 'none') {
    const p = room ? plate : { x: (align === 'left' ? ox : align === 'right' ? ox - f.w : ox - f.w / 2) - px, y: top, w: f.w + 2 * px, h: blockH }
    plates.push({ t: 'svg', svg: plateSvg(kind, p.w, p.h, fill(l.plate.fill), line(l.plate.line), l.plate.radius, u), x: r2(p.x), y: r2(p.y), w: r2(p.w), h: r2(p.h) })
  }
  // A key's face stands higher than its body.
  const lift = kind === 'key' ? blockH * 0.05 : 0

  // ── The lines, in one piece, by line or by word.
  const pieces: Piece[] = []
  const all: KitNode[] = [...plates]
  const far = shadeRoom(sh as Shade, f.cap / 60) + edge + PAD
  let n = 0
  f.lines.forEach((text, i) => {
    const y = y0 + i * f.pitch - lift
    let x = lineX(i)
    const ws = text.split(' ')
    if (split === 'words') {
      for (const w of ws) {
        const ww = widthOf(w, m, f.size, f.gap)
        pieces.push({ nodes: run(w, x, y, ww * 1.2 + 10, n === accent), x: x - far, y: y - f.cap * 0.45 - far, w: ww + 2 * far, h: f.cap * 1.9 + 2 * far, words: w.replace(/\u00a0/g, ' '), delay: n * 0.12 })
        x += widthOf(`${w} `, m, f.size, f.gap) + f.gap
        n++
      }
      return
    }
    const nodes: KitNode[] = []
    if (accent >= n && accent < n + ws.length) {
      // The highlighted word in its own colour: the line in up to three runs.
      const j = accent - n
      for (const [t, on] of [[ws.slice(0, j).join(' '), false], [ws[j], true], [ws.slice(j + 1).join(' '), false]] as [string, boolean][]) {
        if (!t) continue
        nodes.push(...run(t, x, y, widthOf(t, m, f.size, f.gap) * 1.1 + 10, on))
        x += widthOf(`${t} `, m, f.size, f.gap) + f.gap
      }
    } else nodes.push(...run(text, x, y, f.widths[i] * 1.1 + 10, false))
    n += ws.length
    if (split === 'lines') {
      const chars = [...text]
      const whole = f.widths[i] + 2 * far
      pieces.push({
        nodes, x: lineX(i) - far, y: y - f.cap * 0.45 - far, w: whole, h: f.cap * 1.9 + 2 * far, words: text.replace(/\u00a0/g, ' '), delay: f.lines.slice(0, i).reduce((a, t) => a + [...t].length * 0.045, 0),
        steps: chars.map((_, k) => (k === chars.length - 1 ? 1 : (far + widthOf(chars.slice(0, k + 1).join(''), m, f.size, f.gap) + f.gap / 2) / whole)),
      })
    } else all.push(...nodes)
  })
  const [b0, b1] = room ? [plate.y, plate.y + plate.h] : [top, top + blockH]
  if (split === 'none') pieces.push({ nodes: all, x: -far, y: -far, w: bw + 2 * far, h: bh + 2 * far, words: text })
  else if (plates.length) pieces.unshift({ nodes: plates, x: -PAD, y: -PAD, w: bw + 2 * PAD, h: bh + 2 * PAD, plate: true })
  return { pieces, top: b0, bottom: b1 }
}

// ─── Pictures ────────────────────────────────────────────────────────────────────────────────────
function imageNode(l: ImageLayer, a: KitAsset, b: Rect, u: number, hex: (c: string) => string): { node: KitNode; room: number } {
  const edge = l.outline.w * 0.5 * u
  const s: Shadow = l.shadow
  const c = hex(s.c)
  const moving = !!a.loop
  if (l.mask !== 'none' || l.cover) {
    const r = l.mask === 'circle' ? Math.min(b.w, b.h) : l.mask === 'round' ? (l.radius / 100) * Math.min(b.w, b.h) : 0
    const shadow = s.kind === 'none' ? undefined
      : s.kind === 'hard' || s.kind === 'block' ? `${r2(s.size * 0.32 * u)}px ${r2(s.size * 0.32 * u)}px 0px ${c}`
        : s.kind === 'glow' ? `0px 0px ${r2(s.size * 0.8 * u)}px ${c}` : `0px ${r2(s.size * 0.25 * u)}px ${r2(s.size * 0.8 * u)}px ${rgba(c, 55)}`
    const d = l.mask === 'circle' ? Math.min(b.w, b.h) : 0
    const [w, h] = d ? [d, d] : [b.w, b.h]
    const plain = !r && edge < 0.2 && !shadow
    return { node: { t: 'img', asset: a.id, x: r2((b.w - w) / 2), y: r2((b.h - h) / 2), w: r2(w), h: r2(h), cover: true, ...(l.flip ? { flip: true } : {}), ...(plain ? {} : { round: { r: r2(r), edge: r2(edge), c: hex(l.outline.c), ...(shadow ? { shadow } : {}) } }) }, room: Math.ceil(shadeRoom(s as Shade, u)) + 2 }
  }
  const k = Math.min(b.w / a.w, b.h / a.h)
  const [w, h] = [a.w * k, a.h * k]
  const fx: ImageFx = {
    ...(l.tint !== 'none' ? { tint: l.tint === 'white' ? '#ffffff' : '#0d0c0b' } : {}), ...(edge > 0.2 ? { edge: { w: r2(edge), c: hex(l.outline.c) } } : {}),
    ...(s.kind !== 'none' ? { shade: { c, blur: r2(s.kind === 'hard' || s.kind === 'block' ? 0 : s.size * 0.42 * u), dy: r2(s.kind === 'glow' ? 0 : s.size * 0.25 * u), a: s.kind === 'soft' ? 0.55 : 1, ...(s.kind === 'glow' ? { glow: true } : {}) } } : {}),
  }
  return {
    node: { t: 'img', asset: a.id, x: r2((b.w - w) / 2), y: r2((b.h - h) / 2), w: r2(w), h: r2(h), ...(moving ? { motion: true } : {}), ...(l.flip ? { flip: true } : {}), ...(!moving && Object.keys(fx).length ? { fx } : {}) },
    room: moving ? 0 : Math.ceil(shadeRoom(s as Shade, u) + edge * 1.2) + 2,
  }
}

/** A drawn frame on any format: its corners keep their shape, only the straight middle stretches. */
function frameStrips(a: KitAsset, W: number, H: number): KitNode[] {
  const h = (W * a.h) / a.w
  const s = Math.min(0.28 * W, h * 0.3, H * 0.3)
  const mh = ((H - 2 * s) * h) / (h - 2 * s)
  return [
    { t: 'img', asset: a.id, x: 0, y: r2(s - (s / h) * mh), w: W, h: r2(mh), clip: { x: 0, y: r2(s - 0.5), w: W, h: r2(H - 2 * s + 1) } },
    { t: 'img', asset: a.id, x: 0, y: 0, w: W, h: r2(h), clip: { x: 0, y: 0, w: W, h: r2(s) } },
    { t: 'img', asset: a.id, x: 0, y: r2(H - h), w: W, h: r2(h), clip: { x: 0, y: r2(H - s), w: W, h: r2(s) } },
  ]
}

// ─── The whole picture ───────────────────────────────────────────────────────────────────────────
export const VIGNETTE = '~vignette'

/** The layers of one finished picture, bottom to top. `seconds` 0 = a photo (nothing moves). */
export function layoutKit(kit: DesignKit, assets: KitAssets, cv: KitCanvas, o: { texts: OverlayText[]; seconds: number; slide?: number }): KitLayer[] {
  const W = cv.width
  const H = cv.height
  const S = o.seconds
  const video = S > 0
  const tall = isTall(cv)
  const u = W / 1080
  const hex = (c: string) => colorOf(kit, c)
  const texts = o.texts.filter((t) => video || t.slide === (o.slide ?? 1))
  const out: KitLayer[] = []
  const still: Anim = { in: 'none', inD: 0.4, out: 'none', outD: 0.25, loop: 'none', amp: 0, every: 3 }

  if (kit.look.vignette > 0) {
    const a = (kit.look.vignette / 100) * 0.85
    out.push({ id: VIGNETTE, src: VIGNETTE, x: 0, y: 0, w: W, h: H, r: 0, box: { x: 0, y: 0, w: W, h: H, r: 0 }, o: 1, start: 0, end: 0, anim: still, nodes: [{ t: 'svg', x: 0, y: 0, w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><radialGradient id="v" cx="50%" cy="50%" r="72%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${r2(a)}"/></radialGradient><rect width="${W}" height="${H}" fill="url(#v)"/></svg>` }] })
  }

  // Where the words of each text layer really end, for the layers that sit under them.
  const ends = new Map<string, { t: OverlayText | null; bottom: number; start: number; end: number }[]>()
  const instances = (l: Layer): { t: OverlayText | null; start: number; end: number }[] => {
    if (l.hide || l.on === (video ? 'photo' : 'video')) return []
    const role: TextRole | null = l.kind === 'text' && l.role !== 'own' ? l.role : null
    const span = video ? spanAt(l.time, S) : { start: 0, end: 0 }
    if (l.follow) {
      const mine = texts.filter((t) => t.role === l.follow)
      return mine.flatMap((t) => { const w = role && role !== l.follow ? texts.find((x) => x.role === role) : t; return role && !w ? [] : [{ t: role ? w as OverlayText : null, start: video ? t.start : 0, end: video ? t.end : 0 }] })
    }
    if (video && span.end - span.start < 0.15) return []
    if (!role) return [{ t: null, ...span }]
    const t = texts.filter((x) => x.role === role)
    // Words with a fixed time: the ones written for that part of the clip, otherwise the last ones.
    const pick = t.find((x) => !video || (x.start < span.end - 0.1 && x.end > span.start + 0.1)) ?? t[t.length - 1]
    return pick ? [{ t: pick, ...span }] : []
  }
  const push = (l: Layer, n: number, sub: string, b: Rect, piece: { x: number; y: number; w: number; h: number }, nodes: KitNode[], time: { start: number; end: number }, extra: Partial<KitLayer> = {}) => {
    const q = part(b, piece.x, piece.y, piece.w, piece.h)
    const end = video && time.end < S - 0.05 ? r2(time.end) : 0
    out.push({
      id: `${l.id}${n ? `.${n}` : ''}${sub}`, src: l.id, ...q, box: b, o: l.opacity / 100, start: video ? r2(time.start) : 0, end, anim: video ? l.anim : still,
      nodes: nodes.map((x) => ({ ...x, x: r2(x.x - piece.x), y: r2(x.y - piece.y) })), ...extra,
    })
  }

  // Words that others sit under come first in the reckoning, not in the picture.
  const texted = new Map<string, ReturnType<typeof textPieces>>()
  const words = (l: TextLayer, i: { t: OverlayText | null }) => (l.role === 'own' ? l.text : i.t?.text ?? '')
  const measure = (l: TextLayer) => {
    const b = rectOf(boxFor(l, tall), cv)
    const list = instances(l).filter((i) => words(l, i)).map((i, n) => {
      const how = !video || l.curve ? 'none' : l.anim.in === 'words' ? 'words' : l.anim.in === 'type' && !b.r ? 'lines' : 'none'
      const p = textPieces(l, words(l, i), b.w, b.h, u, hex, assets, how)
      texted.set(`${l.id}.${n}`, p)
      return { ...i, bottom: p.bottom }
    })
    ends.set(l.id, list)
    return { b, list }
  }
  const measured = new Map(kit.layers.filter((l): l is TextLayer => l.kind === 'text').map((l) => [l.id, measure({ ...l, font: fontRef(kit, l.font) })]))

  for (const l of kit.layers) {
    if (l.kind === 'text') {
      const { b, list } = measured.get(l.id) as ReturnType<typeof measure>
      list.forEach((i, n) => {
        const p = texted.get(`${l.id}.${n}`) as ReturnType<typeof textPieces>
        let at = b
        let time: { start: number; end: number } = i
        const above = l.under ? kit.layers.find((x) => x.id === l.under) : undefined
        if (above) {
          const over = ends.get(above.id) ?? []
          const best = over.map((x) => ({ x, by: video ? Math.min(x.end, i.end) - Math.max(x.start, i.start) : 1 })).filter((x) => x.by > 0.3 || !video).sort((q, z) => z.by - q.by)[0]?.x
          const f = above as TextLayer
          const ab = rectOf(boxFor(f, tall), cv)
          // Its words begin a line's gap below the last one above; with nothing above, in that place itself.
          const [ax, ay] = [ab.x + ab.w / 2, ab.y + ab.h / 2]
          const from = (best ? best.bottom + (f.plate.kind === 'none' ? 0.5 : 0.65) * l.cap * u : 0) - ab.h / 2 - p.top + b.h / 2
          const side = b.x + b.w / 2 - ax
          at = { ...b, r: ab.r, x: ax + Math.cos(rad(ab.r)) * side - Math.sin(rad(ab.r)) * from - b.w / 2, y: ay + Math.sin(rad(ab.r)) * side + Math.cos(rad(ab.r)) * from - b.h / 2 }
          if (best && video) time = { start: Math.max(i.start, best.start + 0.2), end: Math.min(i.end, best.end) }
        }
        p.pieces.forEach((x, j) => {
          const late = Math.min(x.delay ?? 0, Math.max(0, (time.end || S) - time.start - 0.9))
          push(l, n, p.pieces.length > 1 ? `-${j}` : '', at, x, x.nodes, { start: time.start + (video ? late : 0), end: time.end }, {
            ...(x.words ? { words: x.words } : {}), ...(x.steps ? { steps: x.steps } : {}), ...(x.plate && video ? { anim: { ...l.anim, in: 'fade', inD: 0.25 } } : {}),
          })
        })
      })
      continue
    }
    const list = instances(l)
    if (l.kind === 'frame') {
      const own = l.frame === 'own' && l.asset ? assets[l.asset] : undefined
      const nodes: KitNode[] = own ? frameStrips(own, W, H) : l.frame === 'own' ? [] : [{ t: 'svg', svg: frameSvg(l.frame, W, H, hex(l.color), l.thick), x: 0, y: 0, w: W, h: H }]
      if (nodes.length) list.forEach((i, n) => push(l, n, '', { x: 0, y: 0, w: W, h: H, r: 0 }, { x: 0, y: 0, w: W, h: H }, nodes, i))
      continue
    }
    const b = rectOf(boxFor(l, tall), cv)
    if (l.kind === 'shape' || l.kind === 'art') {
      const { svg, room } = l.kind === 'art' ? art(l, b, u, hex) : shape(l, b, u, hex)
      // A cover over the whole picture reaches a little past its edges, so no seam can show there.
      if (l.kind === 'shape' && l.shape === 'rect' && !l.radius && b.w >= W * 0.995 && !b.r) { b.x -= 8; b.w += 16 }
      list.forEach((i, n) => push(l, n, '', b, { x: -room, y: -room, w: b.w + 2 * room, h: b.h + 2 * room }, [{ t: 'svg', svg, x: -room, y: -room, w: r2(b.w + 2 * room), h: r2(b.h + 2 * room) }], i))
      continue
    }
    // The render model has put the character into the picture itself.
    if (l.scene) continue
    const pic = pictureOf(kit, l)
    const id = video && pic.moving && assets[pic.moving] ? pic.moving : pic.asset ?? pic.moving
    const a = id ? assets[id] ?? STOCK[id] : undefined
    if (!a || !(a.w > 0) || !(a.h > 0)) continue
    const { node, room } = imageNode(l, a, b, u, hex)
    list.forEach((i, n) => push(l, n, '', b, { x: -room, y: -room, w: b.w + 2 * room, h: b.h + 2 * room }, [node], i))
  }
  return out
}

const shape = (l: ShapeLayer, b: Rect, u: number, hex: (c: string) => string) =>
  shapeSvg(l.shape, Math.max(1, b.w), Math.max(1, b.h), {
    fill: { ...l.fill, a: hex(l.fill.a), b: l.fill.b === null ? null : hex(l.fill.b) }, line: { w: l.line.w, c: hex(l.line.c) }, radius: l.radius, detail: l.detail, shadow: { ...l.shadow, c: hex(l.shadow.c) }, u,
  })

const art = (l: ArtLayer, b: Rect, u: number, hex: (c: string) => string) =>
  artSvg(l.paths.map((p) => ({ ...p, fill: p.fill && { ...p.fill, a: hex(p.fill.a), b: p.fill.b === null ? null : hex(p.fill.b) }, line: { w: p.line.w, c: hex(p.line.c) } })), l.vw, l.vh, Math.max(1, b.w), Math.max(1, b.h), { shadow: { ...l.shadow, c: hex(l.shadow.c) }, flip: l.flip, u })

/** How tall a text's box must be for these words at their full size, in % of the width; null = its plate
 *  has a shape of its own and the words fit into that. Used while one writes: the box grows with them. */
export function roomFor(l: TextLayer, text: string, assets: KitAssets): { h: number; rows: number } | null {
  if (PLATE_ROOM[l.plate.kind] || Math.abs(l.curve) >= 4) return null
  const pad = PLATE_PAD[l.plate.kind]?.map((n) => (n * l.plate.pad) / 100) as [number, number] | undefined
  const f = fit(l.upper ? text.toLocaleUpperCase() : text || ' ', fontOf(l.font, assets).m, { cap: l.cap, w: l.tall.w * 10.8, h: 1e6, rows: 8, upper: l.upper, spacing: l.spacing, line: l.line, pad })
  return { h: Math.ceil(((f.h + 2 * f.cap * (pad?.[1] ?? 0)) / 10.8 + (l.cap / 10.8) * 0.5) * 10) / 10, rows: Math.max(1, f.lines.length) }
}

/** The words a finished piece must show (each once), read from the layers themselves. */
export function shownTexts(layers: KitLayer[], o: { texts: OverlayText[] }): string[] {
  // A design may set its words in capitals: the same words are still there.
  const have = layers.map((l) => l.words ?? '').join(' ').replace(/\u00a0/g, ' ').toLowerCase()
  return o.texts.filter((t) => t.text.toLowerCase().split(' ').every((w) => have.includes(w))).map((t) => t.text)
}
export type { Fitted }
