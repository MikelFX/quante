// Content Creator — the design kit: a design is a stack of layers (texts, shapes, pictures, a frame)
// the owner places freely on the picture, each with its own look, time and movement, plus the brand's
// colours and the look of the picture itself. This file is the model: what a kit may hold and how one
// from the browser or the database is cleaned. kit-text.ts breaks the words into lines, kit-layout.ts
// turns a kit into drawn layers, kit-motion.ts moves them — the browser's preview (KitPreview.tsx) and
// the finished file (composite.ts) use the same ones. With a kit the render model is asked for a
// picture WITHOUT words; the words are ours, so they can never be misspelled.
// Tested in __tests__/creator-kit.test.mjs.
import { FONT_LIBRARY, type FontMetrics } from './font-metrics.ts'
import { FRAMES, PLATES, SHAPES, type FrameKind, type PlateKind, type ShapeKind } from './kit-svg.ts'
import { extent, parsePath, pathOf } from './outline.ts'
import { STOCK } from './stock.ts'
import { ENTERS, EXITS, LOOPS, type EnterKind, type ExitKind, type LoopKind } from './kit-motion.ts'

// ─── Assets ──────────────────────────────────────────────────────────────────────────────────────
/** 'photo' = the owner's own picture, 'module' = an element of their own: layers saved together. */
export const ASSET_SLOTS = ['logo', 'logoMotion', 'font', 'character', 'frame', 'headline', 'badge', 'button', 'end', 'photo', 'module'] as const
export type AssetSlot = (typeof ASSET_SLOTS)[number]
/** The parts a customer can have drawn ("the whole look" = all of them at once). */
export const GRAPHIC_SLOTS = ['character', 'frame', 'headline', 'badge', 'button', 'end'] as const
export type GraphicSlot = (typeof GRAPHIC_SLOTS)[number]
export const isGraphicSlot = (v: unknown): v is GraphicSlot => GRAPHIC_SLOTS.includes(v as GraphicSlot)

export interface KitAsset {
  id: string
  slot: AssetSlot
  name: string
  w: number
  h: number
  /** A moving file (logoMotion): seconds of one loop. */
  loop?: number
  /** The colour of words that reads on this graphic. */
  ink?: string
  font?: FontMetrics
}
export type KitAssets = Record<string, KitAsset>

// ─── The kit ─────────────────────────────────────────────────────────────────────────────────────
/** Words written for each piece; every other text is the design's own and always the same. */
export const TEXT_ROLES = ['headline', 'sub', 'badge', 'cta'] as const
export type TextRole = (typeof TEXT_ROLES)[number]
export const TEXT_MAX: Record<TextRole, number> = { headline: 70, sub: 90, badge: 24, cta: 32 }

export const LAYER_KINDS = ['text', 'shape', 'art', 'image', 'frame'] as const
export type LayerKind = (typeof LAYER_KINDS)[number]
export const LAYER_MAX = 30
export const OWN_TEXT_MAX = 120

/** A hex colour, or "@0" … "@7" = that colour of the design, so one change recolours everything. */
export type Color = string
/** "@0" = the brand's font for titles, "@1" = the one for everything else; or a font of its own. */
export const BRAND_FONT = /^@[01]$/
/** Where a layer sits: its middle in % of the width and height, its size in % of the WIDTH, turned by r°. */
export interface Box { x: number; y: number; w: number; h: number; r: number }
/** From `s` seconds after the start (or before the end) to `e` seconds after the start (or before the
 *  end), so a design fits a clip of any length. b 'end' with e 0 = until the end. */
export interface Span { a: 'start' | 'end'; s: number; b: 'start' | 'end'; e: number }
export interface Anim { in: EnterKind; inD: number; out: ExitKind; outD: number; loop: LoopKind; amp: number; every: number }
/** One colour, or a gradient to `b`; oa / ob = opacity in %. angle 0 = to the right, 90 = down. */
export interface Paint { a: Color; b: Color | null; oa: number; ob: number; angle: number }
export interface Line { w: number; c: Color }
/** 'glow' = light from behind, 'block' = the thing has a depth (3D). */
export const SHADOWS = ['none', 'soft', 'hard', 'glow', 'block'] as const
export interface Shadow { kind: (typeof SHADOWS)[number]; c: Color; size: number }
export const SHOW_ON = ['both', 'video', 'photo'] as const
export const ACCENTS = ['none', 'first', 'last', 'longest'] as const
export const TINTS = ['none', 'white', 'black'] as const
export const MASKS = ['none', 'round', 'circle'] as const

interface Base {
  id: string
  name: string
  /** Layers with the same word here move and grow together ('' = by itself). */
  group: string
  hide: boolean
  lock: boolean
  on: (typeof SHOW_ON)[number]
  opacity: number
  /** Its place on 9:16; `post` = its own place on 4:5, or null = worked out from the tall one. */
  tall: Box
  post: Box | null
  /** Shown exactly while these words are (and only when a piece has them); null = `time` decides. */
  follow: TextRole | null
  time: Span
  anim: Anim
}
export interface TextLayer extends Base {
  kind: 'text'
  role: TextRole | 'own'
  /** The words of an own text. */
  text: string
  /** "@0" / "@1" = the brand's fonts, a library font id or the id of the owner's uploaded font. */
  font: string
  /** Height of a capital letter in px of a 1080 px wide picture; long words get smaller to fit the box. */
  cap: number
  rows: number
  align: 'left' | 'center' | 'right'
  valign: 'top' | 'middle' | 'bottom'
  upper: boolean
  spacing: number
  line: number
  fill: Paint
  /** Only the outline is drawn. */
  hollow: boolean
  outline: Line
  shadow: Shadow
  accent: { mode: (typeof ACCENTS)[number]; c: Color }
  curve: number
  plate: { kind: PlateKind; fill: Paint; pad: number; radius: number; line: Line; asset: string | null }
  /** Sits right under what another text layer really shows (however many lines that is). */
  under: string | null
}
export interface ShapeLayer extends Base { kind: 'shape'; shape: ShapeKind; fill: Paint; line: Line; radius: number; detail: number; shadow: Shadow }
/** One line or area of a drawing: `d` = an SVG path in the drawing's own units, fill null = only its line. */
export interface ArtPath { d: string; fill: Paint | null; line: Line; round: boolean }
/** A drawing of one's own (by hand or written by the AI): `vw` × `vh` units stretched into the box. */
export interface ArtLayer extends Base { kind: 'art'; paths: ArtPath[]; vw: number; vh: number; flip: boolean; shadow: Shadow }
export interface ImageLayer extends Base {
  kind: 'image'
  asset: string | null
  /** A logo's moving version, shown in videos. */
  moving: string | null
  /** The place of the brand's logo: with no picture of its own it shows the brand kit's. */
  logo: boolean
  /** Not laid over the picture: the render model puts the character into the scene itself. */
  scene: boolean
  cover: boolean
  mask: (typeof MASKS)[number]
  radius: number
  flip: boolean
  tint: (typeof TINTS)[number]
  outline: Line
  shadow: Shadow
}
/** Runs around the whole picture; `thick` in % of its usual size. */
export interface FrameLayer extends Base { kind: 'frame'; frame: FrameKind; color: Color; thick: number; asset: string | null }
export type Layer = TextLayer | ShapeLayer | ArtLayer | ImageLayer | FrameLayer

/** How the picture under the layers is graded; all 0 = as it was made. */
export interface Look { light: number; contrast: number; color: number; warm: number; vignette: number }

/** The brand kit: colours, two fonts and the logo in one place, and the layers built from them. */
export interface DesignKit {
  v: 2
  colors: string[]
  /** For titles, for everything else. */
  fonts: [string, string]
  /** The brand's logo and its moving version. */
  logo: string | null
  moving: string | null
  look: Look
  /** What the layers lie on while one draws, and in a picture taken straight from the editor. A piece
   *  made by the AI has its own picture there instead. */
  back: Back
  layers: Layer[]
}
export const BACKS = ['sample', 'photo', 'color', 'none'] as const
/** 'sample' = our own demo shot, 'none' = see-through. */
export interface Back { kind: (typeof BACKS)[number]; asset: string | null; color: Color }

// ─── Making layers ───────────────────────────────────────────────────────────────────────────────
export const NO_BACK: Back = { kind: 'sample', asset: null, color: '@0' }
export const NO_LOOK: Look = { light: 0, contrast: 0, color: 0, warm: 0, vignette: 0 }
export const solid = (a: Color, oa = 100): Paint => ({ a, b: null, oa, ob: 100, angle: 90 })
export const fade = (a: Color, b: Color, angle = 90, oa = 100, ob = 100): Paint => ({ a, b, oa, ob, angle })
export const box = (x: number, y: number, w: number, h: number, r = 0): Box => ({ x, y, w, h, r })
export const FULL: Box = { x: 50, y: 50, w: 100, h: 178, r: 0 }
export const ALWAYS: Span = { a: 'start', s: 0, b: 'end', e: 0 }
export const STILL: Anim = { in: 'none', inD: 0.4, out: 'none', outD: 0.25, loop: 'none', amp: 40, every: 3 }
const NO_LINE: Line = { w: 0, c: '#0d0c0b' }
const NO_SHADOW: Shadow = { kind: 'none', c: '#000000', size: 40 }

const BASE: Base = { id: '', name: '', group: '', hide: false, lock: false, on: 'both', opacity: 100, tall: box(50, 50, 40, 20), post: null, follow: null, time: ALWAYS, anim: STILL }
export const TEXT: TextLayer = {
  ...BASE, kind: 'text', role: 'own', text: '', font: 'archivo', cap: 60, rows: 4, align: 'left', valign: 'top', upper: false, spacing: 0, line: 100, fill: solid('#ffffff'), hollow: false,
  outline: NO_LINE, shadow: NO_SHADOW, accent: { mode: 'none', c: '@1' }, curve: 0, plate: { kind: 'none', fill: solid('#0d0c0b'), pad: 100, radius: 10, line: NO_LINE, asset: null }, under: null,
}
export const SHAPE: ShapeLayer = { ...BASE, kind: 'shape', shape: 'rect', fill: solid('@1'), line: NO_LINE, radius: 0, detail: 50, shadow: NO_SHADOW }
export const ART: ArtLayer = { ...BASE, kind: 'art', paths: [], vw: 100, vh: 100, flip: false, shadow: NO_SHADOW }
export const IMAGE: ImageLayer = { ...BASE, kind: 'image', asset: null, moving: null, logo: false, scene: false, cover: false, mask: 'none', radius: 12, flip: false, tint: 'none', outline: NO_LINE, shadow: NO_SHADOW }
export const FRAME: FrameLayer = { ...BASE, kind: 'frame', tall: FULL, frame: 'line', color: '#ffffff', thick: 100, asset: null }

/** What a design starts with when nothing has been chosen. */
export const DEFAULT_KIT: DesignKit = {
  v: 2, colors: ['#1d1b18', '#ff5e24', '#faf6ee'], fonts: ['archivo', 'inter'], logo: null, moving: null, look: NO_LOOK, back: NO_BACK,
  layers: [
    { ...TEXT, id: 'title', font: '@0', role: 'headline', follow: 'headline', tall: box(47.5, 27, 82, 34), cap: 70, shadow: { kind: 'soft', c: '#000000', size: 45 }, anim: { ...STILL, in: 'rise', out: 'fade' } },
    { ...TEXT, id: 'sub', role: 'sub', follow: 'sub', font: '@1', tall: box(47.5, 50, 82, 12), cap: 31, under: 'title', shadow: { kind: 'soft', c: '#000000', size: 45 }, anim: { ...STILL, in: 'fade', out: 'fade' } },
    { ...TEXT, id: 'cta', role: 'cta', follow: 'cta', font: '@1', rows: 1, tall: box(47.5, 74, 82, 12), cap: 34, valign: 'bottom', plate: { ...TEXT.plate, kind: 'pill', fill: solid('@1') }, anim: { ...STILL, in: 'pop', out: 'fade' } },
  ],
}

// ─── Colours ─────────────────────────────────────────────────────────────────────────────────────
export function colorOf(kit: Pick<DesignKit, 'colors'>, c: Color): string {
  return c[0] === '@' ? kit.colors[Number(c[1])] ?? '#0d0c0b' : c
}
export function lum(color: string): number {
  const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrast = (a: string, b: string) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Ink or white on this colour: white as soon as it reads well (big, bold words), otherwise ink. */
export const inkOn = (color: string) => (contrast(color, '#ffffff') >= 3.4 || contrast(color, '#ffffff') >= contrast(color, '#0d0c0b') ? '#ffffff' : '#0d0c0b')

/** Runs `f` over every colour a kit uses. */
export function mapColors(kit: DesignKit, f: (c: Color) => Color): DesignKit {
  const walk = <T>(v: T, key = ''): T => {
    if (typeof v === 'string') return (['a', 'b', 'c', 'color'].includes(key) && /^(#[0-9a-f]{6}|@[0-7])$/i.test(v) ? f(v) : v) as T
    if (Array.isArray(v)) return v.map((x) => walk(x)) as T
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) as T
    return v
  }
  return { ...kit, back: { ...kit.back, color: f(kit.back.color) }, layers: walk(kit.layers) }
}
/** Takes one colour out of the design: whatever used it keeps the colour it had. */
export function dropColor(kit: DesignKit, i: number): DesignKit {
  const gone = kit.colors[i]
  const out = mapColors(kit, (c) => (c === `@${i}` ? gone : c[0] === '@' && Number(c[1]) > i ? `@${Number(c[1]) - 1}` : c))
  return { ...out, colors: kit.colors.filter((_, j) => j !== i) }
}

// ─── Cleaning ────────────────────────────────────────────────────────────────────────────────────
type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const pick = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def)
const num = (v: unknown, lo: number, hi: number, def: number) => { const n = typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100 : def }
const hue = (v: unknown, def: Color): Color => (typeof v === 'string' && /^(#[0-9a-f]{6}|@[0-7])$/i.test(v.trim()) ? v.trim().toLowerCase() : def)
const line1 = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

export const libraryFont = (id: string) => FONT_LIBRARY.find((f) => f.id === id)

const paint = (v: unknown, d: Paint): Paint => { const r = obj(v); return { a: hue(r.a, d.a), b: r.b === null || r.b === undefined ? null : hue(r.b, d.a), oa: num(r.oa, 0, 100, d.oa), ob: num(r.ob, 0, 100, d.ob), angle: num(r.angle, 0, 360, d.angle) } }
const lineOf = (v: unknown, d: Line): Line => { const r = obj(v); return { w: num(r.w, 0, 100, d.w), c: hue(r.c, d.c) } }
const shadowOf = (v: unknown): Shadow => { const r = obj(v); return { kind: pick(r.kind, SHADOWS, 'none'), c: hue(r.c, '#000000'), size: num(r.size, 1, 100, 40) } }
const boxOf = (v: unknown, d: Box): Box => { const r = obj(v); return { x: num(r.x, -60, 160, d.x), y: num(r.y, -60, 160, d.y), w: num(r.w, 1, 220, d.w), h: num(r.h, 0.4, 300, d.h), r: num(r.r, -180, 180, d.r) } }
const spanOf = (v: unknown): Span => { const r = obj(v); return { a: pick(r.a, ['start', 'end'] as const, 'start'), s: num(r.s, 0, 60, 0), b: pick(r.b, ['start', 'end'] as const, 'end'), e: num(r.e, 0, 60, 0) } }
const animOf = (v: unknown): Anim => {
  const r = obj(v)
  return { in: pick(r.in, ENTERS, 'none'), inD: num(r.inD, 0.1, 2, 0.4), out: pick(r.out, EXITS, 'none'), outD: num(r.outD, 0.1, 2, 0.25), loop: pick(r.loop, LOOPS, 'none'), amp: num(r.amp, 5, 100, 40), every: num(r.every, 0.6, 20, 3) }
}

export const ART_PATHS = 60
export const ART_POINTS = 1600
/** The paths of a drawing, read and written anew: only numbers can come through. */
function pathsOf(v: unknown): ArtPath[] {
  let points = 0
  return (Array.isArray(v) ? v : []).slice(0, ART_PATHS).flatMap((x): ArtPath[] => {
    const r = obj(x)
    if (typeof r.d !== 'string') return []
    const c = parsePath(r.d.slice(0, 20_000), ART_POINTS - points)
    points += c.reduce((n, q) => n + q.n.length, 0)
    const d = c.map((q) => pathOf(q.n, q.z)).join('')
    const line = lineOf(r.line, NO_LINE)
    const fill = r.fill ? paint(r.fill, solid('#0d0c0b')) : null
    return d && (fill || line.w > 0) ? [{ d, fill, line, round: r.round !== false }] : []
  })
}
/** A drawing cut to what is really drawn, its box shaped like it (its width and place stay). */
export function trimArt(l: ArtLayer): ArtLayer {
  const lists = l.paths.map((p) => parsePath(p.d, ART_POINTS))
  const e = extent(lists.flat().map((c) => ({ nodes: c.n, closed: c.z })))
  if (!e) return l
  const m = Math.max(0, ...l.paths.map((p) => p.line.w)) / 2
  const [w, h] = [Math.max(1, e.w + 2 * m), Math.max(1, e.h + 2 * m)]
  return { ...l, vw: Math.round(w * 10) / 10, vh: Math.round(h * 10) / 10, paths: l.paths.map((p, i) => ({ ...p, d: lists[i].map((c) => pathOf(c.n, c.z, (x, y) => [x - e.x + m, y - e.y + m])).join('') })), tall: { ...l.tall, h: Math.round(((l.tall.w * h) / w) * 100) / 100 }, post: l.post && { ...l.post, h: Math.round(((l.post.w * h) / w) * 100) / 100 } }
}

/**
 * Cleans a kit from the browser or the database: known kinds and values only, numbers inside their
 * limits. A file is kept only when it is in `assets` (the caller loads those from the owner's own rows)
 * and of a kind that belongs there, so a kit can never point at somebody else's file.
 */
export function normalizeKit(raw: unknown, assets: KitAssets, colors?: string[]): DesignKit {
  const r = obj(raw)
  if (r.v !== 2 || !Array.isArray(r.layers)) return { ...DEFAULT_KIT, ...(colors?.length ? { colors } : {}) }
  const files: KitAssets = { ...STOCK, ...assets }
  const own = (v: unknown, ...slots: AssetSlot[]) => (typeof v === 'string' && files[v] && slots.includes(files[v].slot) ? v : null)
  const known = (v: unknown): v is string => typeof v === 'string' && !!(libraryFont(v) || (assets[v]?.slot === 'font' && assets[v].font))
  const font = (v: unknown) => (known(v) || (typeof v === 'string' && BRAND_FONT.test(v)) ? v as string : '@0')
  const pair = Array.isArray(r.fonts) ? r.fonts : []
  const seen = new Set<string>()
  const layers = r.layers.slice(0, LAYER_MAX).map((x, i): Layer | null => {
    const l = obj(x)
    let id = typeof l.id === 'string' && /^[a-z0-9]{1,16}$/i.test(l.id) ? l.id : `l${i}`
    while (seen.has(id)) id = `${id.slice(0, 12)}x${i}`
    seen.add(id)
    const kind = LAYER_KINDS.find((k) => k === l.kind)
    if (!kind) return null
    const base: Base = {
      id, name: line1(l.name, 40), group: typeof l.group === 'string' && /^[a-z0-9]{1,16}$/i.test(l.group) ? l.group : '', hide: l.hide === true, lock: l.lock === true, on: pick(l.on, SHOW_ON, 'both'), opacity: num(l.opacity, 5, 100, 100),
      tall: boxOf(l.tall, BASE.tall), post: l.post ? boxOf(l.post, boxOf(l.tall, BASE.tall)) : null, follow: TEXT_ROLES.find((x) => x === l.follow) ?? null, time: spanOf(l.time), anim: animOf(l.anim),
    }
    if (kind === 'text') {
      const p = obj(l.plate)
      const plateAsset = own(p.asset, 'headline', 'badge', 'button', 'character')
      const plate = pick(p.kind, PLATES, 'none')
      const role = pick(l.role, [...TEXT_ROLES, 'own'] as const, 'own')
      const a = obj(l.accent)
      return {
        ...base, kind, role, text: role === 'own' ? line1(l.text, OWN_TEXT_MAX) : '', font: font(l.font), cap: num(l.cap, 14, 420, TEXT.cap), rows: Math.round(num(l.rows, 1, 8, TEXT.rows)),
        align: pick(l.align, ['left', 'center', 'right'] as const, 'left'), valign: pick(l.valign, ['top', 'middle', 'bottom'] as const, 'top'), upper: l.upper === true,
        spacing: num(l.spacing, -8, 60, 0), line: num(l.line, 60, 200, 100), fill: paint(l.fill, TEXT.fill), hollow: l.hollow === true, outline: lineOf(l.outline, NO_LINE), shadow: shadowOf(l.shadow),
        accent: { mode: pick(a.mode, ACCENTS, 'none'), c: hue(a.c, '@1') }, curve: Math.round(num(l.curve, -100, 100, 0)), under: typeof l.under === 'string' ? l.under : null,
        plate: { kind: plate === 'own' && !plateAsset ? 'none' : plate, fill: paint(p.fill, TEXT.plate.fill), pad: num(p.pad, 0, 300, 100), radius: num(p.radius, 0, 100, 10), line: lineOf(p.line, NO_LINE), asset: plateAsset },
      }
    }
    if (kind === 'shape') return { ...base, kind, shape: pick(l.shape, SHAPES, 'rect'), fill: paint(l.fill, SHAPE.fill), line: lineOf(l.line, NO_LINE), radius: num(l.radius, 0, 100, 0), detail: num(l.detail, 0, 100, 50), shadow: shadowOf(l.shadow) }
    if (kind === 'art') {
      const paths = pathsOf(l.paths)
      return paths.length ? { ...base, kind, paths, vw: num(l.vw, 1, 4000, 100), vh: num(l.vh, 1, 4000, 100), flip: l.flip === true, shadow: shadowOf(l.shadow) } : null
    }
    if (kind === 'frame') {
      const asset = own(l.asset, 'frame')
      const frame = pick(l.frame, FRAMES, 'line')
      return { ...base, kind, tall: FULL, post: null, frame: frame === 'own' && !asset ? 'line' : frame, color: hue(l.color, '#ffffff'), thick: num(l.thick, 30, 250, 100), asset }
    }
    const asset = own(l.asset, 'logo', 'character', 'headline', 'badge', 'button', 'end', 'frame', 'photo')
    const moving = own(l.moving, 'logoMotion')
    return {
      ...base, kind, asset, moving, logo: l.logo === true || !!moving || (!!asset && files[asset].slot === 'logo'), scene: l.scene === true && !!asset && files[asset].slot === 'character', cover: l.cover === true,
      mask: pick(l.mask, MASKS, 'none'), radius: num(l.radius, 0, 50, 12), flip: l.flip === true, tint: pick(l.tint, TINTS, 'none'), outline: lineOf(l.outline, NO_LINE), shadow: shadowOf(l.shadow),
    }
  }).filter((l): l is Layer => !!l)
  const texts = new Set(layers.filter((l) => l.kind === 'text').map((l) => l.id))
  for (const l of layers) if (l.kind === 'text' && l.under && (l.under === l.id || !texts.has(l.under) || (layers.find((x) => x.id === l.under) as TextLayer).under)) l.under = null
  const k = obj(r.look)
  const b = obj(r.back)
  const ground = own(b.asset, 'photo', 'end', 'character')
  const kind = pick(b.kind, BACKS, 'sample')
  const palette = (colors ?? (Array.isArray(r.colors) ? r.colors : [])).filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8).map((c) => c.toLowerCase())
  return {
    v: 2, colors: palette, fonts: [known(pair[0]) ? pair[0] : DEFAULT_KIT.fonts[0], known(pair[1]) ? pair[1] : DEFAULT_KIT.fonts[1]], logo: own(r.logo, 'logo'), moving: own(r.moving, 'logoMotion'), layers,
    back: { kind: kind === 'photo' && !ground ? 'sample' : kind, asset: kind === 'photo' ? ground : null, color: hue(b.color, '@0') },
    look: { light: num(k.light, -50, 50, 0), contrast: num(k.contrast, -50, 50, 0), color: num(k.color, -100, 100, 0), warm: num(k.warm, -50, 50, 0), vignette: num(k.vignette, 0, 100, 0) },
  }
}

// ─── Reading a kit ───────────────────────────────────────────────────────────────────────────────
/** The font a layer's reference really means. */
export const fontRef = (k: Pick<DesignKit, 'fonts'>, ref: string) => (BRAND_FONT.test(ref) ? k.fonts[Number(ref[1])] : ref)
/** The fonts a kit sets its words in. */
export const kitFonts = (k: DesignKit): string[] => [...new Set(k.layers.flatMap((l) => (l.kind === 'text' ? [fontRef(k, l.font)] : [])))]
/** The files a picture shows: its own, or the brand's logo in the place of a logo. */
export const pictureOf = (k: Pick<DesignKit, 'logo' | 'moving'>, l: ImageLayer): { asset: string | null; moving: string | null } =>
  l.logo && !l.asset && !l.moving ? { asset: k.logo, moving: k.moving } : { asset: l.asset, moving: l.moving }

/** Every file of the owner a kit really uses (the built-in stickers are not files of theirs). */
export function kitAssetIds(k: DesignKit): string[] {
  const ids = [...[...kitFonts(k), ...k.fonts].filter((f) => !libraryFont(f)), k.logo, k.moving, k.back.asset, ...k.layers.flatMap((l) => (l.kind === 'text' ? [l.plate.kind === 'own' ? l.plate.asset : null] : l.kind === 'image' ? [l.asset, l.moving] : l.kind === 'frame' ? [l.asset] : []))]
  return [...new Set(ids.filter((x): x is string => !!x && !STOCK[x]))]
}

/** The kit as somebody else gets it: never the author's logo, photos or uploaded font; their places stay. */
export function kitForOthers(k: DesignKit, assets: KitAssets): DesignKit {
  const theirs = (l: ImageLayer) => l.logo || (!!l.asset && assets[l.asset]?.slot === 'photo')
  const font = (f: string, i: 0 | 1) => (libraryFont(f) ? f : DEFAULT_KIT.fonts[i])
  return { ...k, fonts: [font(k.fonts[0], 0), font(k.fonts[1], 1)], logo: null, moving: null, back: k.back.kind === 'photo' ? NO_BACK : k.back, layers: k.layers.map((l) => (l.kind === 'text' && !BRAND_FONT.test(l.font) && !libraryFont(l.font) ? { ...l, font: '@0' } : l.kind === 'image' && theirs(l) ? { ...l, asset: null, moving: null } : l)) }
}

const shown = (k: DesignKit) => k.layers.filter((l) => !l.hide)
/** The words a design has a place for. */
export const kitRoles = (k: DesignKit): TextRole[] => TEXT_ROLES.filter((r) => shown(k).some((l) => l.kind === 'text' && l.role === r))
/** Seconds at the end that a layer over the whole picture covers (the closing card); 0 = none. */
export function kitEnd(k: DesignKit): number {
  const covers = shown(k).filter((l) => (l.kind === 'shape' || (l.kind === 'image' && l.cover && !!l.asset)) && !l.follow && l.on !== 'photo' && l.time.a === 'end' && l.tall.w >= 99 && l.tall.h >= 170 && l.opacity > 90 && (l.kind !== 'shape' || (l.shape === 'rect' && l.fill.oa > 90)))
  return Math.max(0, ...covers.map((l) => l.time.s))
}
/** The character the render model is to put into the scene itself. */
export const kitCharacter = (k: DesignKit): string | null => (shown(k).find((l) => l.kind === 'image' && l.scene) as ImageLayer | undefined)?.asset ?? null

/** What the render model is told when our layers carry the words. */
export function kitPromptNote(kit: DesignKit, assets: KitAssets, o: { characterRef?: boolean }): string {
  const titles = shown(kit).filter((l) => l.kind === 'text' && l.role === 'headline' && l.time.a === 'start')
  const where = [...new Set(titles.map((l) => (l.tall.y < 38 ? 'the upper third' : l.tall.y > 62 ? 'the lower third' : 'the middle')))]
  const end = kitEnd(kit)
  const lines = [
    'On-screen text: none. Do not show any words, letters, numbers, captions, buttons, frames or logos; they are added afterwards.',
    ...(where.length || end ? [`Composition: ${where.length ? `keep ${where.join(' and ')} calm and uncluttered, because the title is placed there` : 'keep the product clear of the edges'}${end ? `; the last ${end} seconds are covered by a closing card, so nothing important may happen there` : ''}.`] : []),
  ]
  const who = kitCharacter(kit)
  if (o.characterRef && who && assets[who]) lines.push('Character: the LAST reference picture shows the brand\'s own drawn character. Put this character into the scene as a living part of it, with exactly the same shape, colours and proportions in every shot.')
  return lines.join('\n')
}
