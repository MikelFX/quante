// Content Creator — the design kit: the font, text style, logo (still and moving) and own graphics a
// design carries, and the one layout that turns them into layers on a finished picture. Pure and used
// twice: the browser draws the layers as DOM (KitPreview.tsx), the server draws the same layers as
// transparent PNGs and burns them in with ffmpeg (composite.ts). With a kit the render model is asked
// for a picture WITHOUT words; the words are ours, so they can never be misspelled.
// Tested in __tests__/creator-kit.test.mjs.
import { FONT_LIBRARY, type FontMetrics } from './font-metrics.ts'
import { BADGES, BUTTONS, FRAMES, FRAME_INSET, badgeSvg, buttonSvg, frameSvg, plateSvg, type BadgeKind, type ButtonKind, type FrameKind } from './kit-svg.ts'

// ─── Assets ──────────────────────────────────────────────────────────────────────────────────────
export const ASSET_SLOTS = ['logo', 'logoMotion', 'font', 'character', 'frame', 'headline', 'badge', 'button', 'end'] as const
export type AssetSlot = (typeof ASSET_SLOTS)[number]
/** The parts of the interface a merchant can have drawn ("the whole look" = all of them at once). */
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
export const TEXT_LOOKS = ['plain', 'shadow', 'outline', 'box', 'lines', 'torn', 'ribbon', 'brush', 'own'] as const
export type TextLook = (typeof TEXT_LOOKS)[number]
export const TEXT_MOTIONS = ['none', 'fade', 'rise', 'pop', 'words'] as const
export type TextMotion = (typeof TEXT_MOTIONS)[number]
export const TEXT_SIZES = ['S', 'M', 'L'] as const
export const TEXT_PLACES = ['top', 'middle', 'bottom'] as const
export const LOGO_PLACES = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'] as const
export type LogoPlace = (typeof LOGO_PLACES)[number]
export const LOGO_WHEN = ['always', 'start', 'end'] as const
/** A plate under the logo, for a dark logo on dark pictures and the other way round. */
export const LOGO_BACKS = ['none', 'light', 'dark'] as const
const BACK_COLOR = { none: '', light: '#ffffff', dark: '#0d0c0b' } as const

export interface DesignKit {
  text: {
    /** A library font id or the id of the owner's uploaded font. */
    heading: string
    body: string
    upper: boolean
    look: TextLook
    color: string
    back: string
    size: (typeof TEXT_SIZES)[number]
    place: (typeof TEXT_PLACES)[number]
    align: 'left' | 'center'
    motion: TextMotion
    asset: string | null
  }
  logo: { still: string | null; motion: string | null; show: 'still' | 'motion'; place: LogoPlace; size: number; when: (typeof LOGO_WHEN)[number]; back: (typeof LOGO_BACKS)[number] }
  character: { asset: string | null; mode: 'scene' | 'sticker'; side: 'left' | 'right'; size: number }
  frame: { kind: FrameKind; color: string; asset: string | null }
  badge: { kind: BadgeKind; color: string; asset: string | null }
  button: { kind: ButtonKind; color: string; asset: string | null }
  end: { kind: 'none' | 'color' | 'own'; color: string; asset: string | null }
}

export const DEFAULT_KIT: DesignKit = {
  text: { heading: 'archivo', body: 'inter', upper: false, look: 'shadow', color: '#ffffff', back: '#0d0c0b', size: 'M', place: 'top', align: 'left', motion: 'rise', asset: null },
  logo: { still: null, motion: null, show: 'still', place: 'br', size: 22, when: 'always', back: 'none' },
  character: { asset: null, mode: 'sticker', side: 'right', size: 38 },
  frame: { kind: 'none', color: '#ffffff', asset: null },
  badge: { kind: 'circle', color: '#e0317f', asset: null },
  button: { kind: 'pill', color: '#ff5e24', asset: null },
  end: { kind: 'none', color: '#faf6ee', asset: null },
}

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const pick = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def)
const hex = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : def)
const range = (v: unknown, lo: number, hi: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(hi, Math.max(lo, n)) : def }

export const libraryFont = (id: string) => FONT_LIBRARY.find((f) => f.id === id)

/**
 * Cleans a kit from the browser or the database. An asset is kept only when it is in `assets` (the
 * caller loads those from the owner's own rows) and made for that slot, so a kit can never point at
 * somebody else's file. "own" without its graphic falls back to the built-in look.
 */
export function normalizeKit(raw: unknown, assets: KitAssets): DesignKit {
  const r = obj(raw)
  const d = DEFAULT_KIT
  const t = obj(r.text); const l = obj(r.logo); const c = obj(r.character); const f = obj(r.frame); const b = obj(r.badge); const u = obj(r.button); const e = obj(r.end)
  const own = (v: unknown, slot: AssetSlot) => (typeof v === 'string' && assets[v]?.slot === slot ? v : null)
  const font = (v: unknown, def: string) => (typeof v === 'string' && (libraryFont(v) || (assets[v]?.slot === 'font' && assets[v].font)) ? v : def)
  const kindOf = <T extends string>(v: unknown, list: readonly T[], def: T, asset: string | null) => { const k = pick(v, list, def); return k === 'own' && !asset ? def : k }
  const textAsset = own(t.asset, 'headline')
  const frameAsset = own(f.asset, 'frame')
  const badgeAsset = own(b.asset, 'badge')
  const buttonAsset = own(u.asset, 'button')
  const endAsset = own(e.asset, 'end')
  const still = own(l.still, 'logo')
  const motion = own(l.motion, 'logoMotion')
  return {
    text: {
      heading: font(t.heading, d.text.heading), body: font(t.body, d.text.body), upper: t.upper === true,
      look: kindOf(t.look, TEXT_LOOKS, d.text.look, textAsset), color: hex(t.color, d.text.color), back: hex(t.back, d.text.back),
      size: pick(t.size, TEXT_SIZES, d.text.size), place: pick(t.place, TEXT_PLACES, d.text.place), align: pick(t.align, ['left', 'center'] as const, d.text.align),
      motion: pick(t.motion, TEXT_MOTIONS, d.text.motion), asset: textAsset,
    },
    logo: {
      still, motion, show: l.show === 'motion' && motion ? 'motion' : 'still', place: pick(l.place, LOGO_PLACES, d.logo.place),
      size: range(l.size, 8, 45, d.logo.size), when: pick(l.when, LOGO_WHEN, d.logo.when), back: pick(l.back, LOGO_BACKS, 'none'),
    },
    character: { asset: own(c.asset, 'character'), mode: pick(c.mode, ['scene', 'sticker'] as const, d.character.mode), side: pick(c.side, ['left', 'right'] as const, d.character.side), size: range(c.size, 18, 60, d.character.size) },
    frame: { kind: kindOf(f.kind, FRAMES, 'none', frameAsset), color: hex(f.color, d.frame.color), asset: frameAsset },
    badge: { kind: kindOf(b.kind, BADGES, d.badge.kind, badgeAsset), color: hex(b.color, d.badge.color), asset: badgeAsset },
    button: { kind: kindOf(u.kind, BUTTONS, d.button.kind, buttonAsset), color: hex(u.color, d.button.color), asset: buttonAsset },
    end: { kind: kindOf(e.kind, ['none', 'color', 'own'] as const, 'none', endAsset), color: hex(e.color, d.end.color), asset: endAsset },
  }
}

/** Every asset a kit really uses. */
export function kitAssetIds(k: DesignKit): string[] {
  const ids = [
    libraryFont(k.text.heading) ? null : k.text.heading, libraryFont(k.text.body) ? null : k.text.body, k.text.asset, k.logo.still, k.logo.motion,
    k.character.asset, k.frame.asset, k.badge.asset, k.button.asset, k.end.asset,
  ]
  return [...new Set(ids.filter((x): x is string => !!x))]
}

/** The kit as somebody else gets it: never the author's logo, uploaded font or anything of theirs. */
export function kitForOthers(k: DesignKit): DesignKit {
  return {
    ...k,
    text: { ...k.text, heading: libraryFont(k.text.heading) ? k.text.heading : DEFAULT_KIT.text.heading, body: libraryFont(k.text.body) ? k.text.body : DEFAULT_KIT.text.body },
    logo: { ...k.logo, still: null, motion: null, show: 'still' },
  }
}

export function lum(color: string): number {
  const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrast = (a: string, b: string) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Ink or white on this colour: white as soon as it reads well (big, bold words), otherwise ink. */
export const inkOn = (color: string) => (contrast(color, '#ffffff') >= 3.4 || contrast(color, '#ffffff') >= contrast(color, '#0d0c0b') ? '#ffffff' : '#0d0c0b')

// ─── Words on the picture ────────────────────────────────────────────────────────────────────────
export const TEXT_ROLES = ['headline', 'sub', 'badge', 'cta'] as const
export type TextRole = (typeof TEXT_ROLES)[number]
export interface OverlayText { role: TextRole; text: string; start: number; end: number; slide: number }

export const TEXT_MAX: Record<TextRole, number> = { headline: 70, sub: 90, badge: 24, cta: 32 }
const ENTER = 0.35
const LEAVE = 0.22
export const END_SECONDS = 2.2
const MIN_SHOW = 1.2

/** One line, no emoji or symbols a font would not have, cut at a word. */
export function cleanOverlay(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  const t = v.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|[\u{E0000}-\u{E007F}]/gu, '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  return (cut.lastIndexOf(' ') > max * 0.5 ? cut.slice(0, cut.lastIndexOf(' ')) : t.slice(0, max)).replace(/[\s,;:–-]+$/, '')
}

/**
 * Cleans the words and their times: known roles, one badge and one call to action, headlines one after
 * another (never two at once in the same place), everything inside the clip and long enough to read.
 */
export function planTexts(raw: unknown, o: { seconds: number; slides: number; endCard: boolean }): OverlayText[] {
  const S = o.seconds
  const last = o.endCard ? Math.max(MIN_SHOW, S - END_SECONDS) : S
  const seen = new Set<string>()
  const items = (Array.isArray(raw) ? raw : []).slice(0, 16).map((x) => {
    const r = obj(x)
    const role = pick(r.role, TEXT_ROLES, 'headline')
    const num = (v: unknown, def: number) => { const n = Number(v); return Number.isFinite(n) ? n : def }
    return { role, text: cleanOverlay(r.text, TEXT_MAX[role]), start: num(r.start, 0), end: num(r.end, S), slide: Math.min(o.slides, Math.max(1, Math.round(num(r.slide, 1)))) }
  }).filter((t) => {
    const k = `${t.slide}|${t.text.toLowerCase()}`
    if (!t.text || seen.has(k)) return false
    seen.add(k)
    return true
  })
  if (!(S > 0)) {
    // Photos: one of each role per slide.
    const taken = new Set<string>()
    return items.filter((t) => { const k = `${t.slide}|${t.role}`; if (taken.has(k)) return false; taken.add(k); return true }).map((t) => ({ ...t, start: 0, end: 0 }))
  }
  const out: OverlayText[] = []
  for (const role of TEXT_ROLES) {
    const max = role === 'headline' ? 4 : role === 'sub' ? 3 : 1
    const list = items.filter((t) => t.role === role).slice(0, max).sort((a, b) => a.start - b.start)
    const lim = role === 'cta' && o.endCard ? S : last
    let from = 0
    list.forEach((t, i) => {
      // Leave room for the ones still to come.
      const room = lim - (list.length - 1 - i) * MIN_SHOW
      const start = Math.min(Math.max(from, t.start), Math.max(from, room - MIN_SHOW))
      const next = list[i + 1]
      const want = next && next.start > start + MIN_SHOW ? Math.min(t.end, next.start) : t.end
      const end = Math.min(room, Math.max(start + MIN_SHOW, want))
      out.push({ ...t, slide: 1, start: r2(start), end: r2(end) })
      from = end
    })
  }
  return out
}
const r2 = (n: number) => Math.round(n * 100) / 100

// ─── Measuring and breaking lines ────────────────────────────────────────────────────────────────
export function widthOf(text: string, m: FontMetrics, size: number): number {
  let w = 0
  for (const ch of text) {
    let c = ch.codePointAt(0) as number
    if (c === 0xa0) c = 0x20
    if (c < 0x20 || c > 0x7e) c = ch.normalize('NFD').codePointAt(0) as number
    w += c >= 0x20 && c <= 0x7e ? m.adv[c - 0x20] : m.adv[0x6e - 0x20] * 1.15
  }
  return (w / m.upm) * size
}

/** Words that may stand on one line; a one-letter word (a, v, s, k …) stays with the next one. */
function wordsOf(text: string): string[] {
  const out: string[] = []
  for (const w of text.split(' ').filter(Boolean)) {
    const prev = out[out.length - 1]
    if (prev && /(^|\u00a0)\p{L}$/u.test(prev)) out[out.length - 1] = `${prev}\u00a0${w}`
    else out.push(w)
  }
  return out
}

function greedy(words: string[], m: FontMetrics, size: number, maxW: number): string[] {
  const lines: string[] = []
  for (const w of words) {
    const cur = lines[lines.length - 1]
    if (cur !== undefined && widthOf(`${cur} ${w}`, m, size) <= maxW) lines[lines.length - 1] = `${cur} ${w}`
    else lines.push(w)
  }
  return lines
}

/** As few lines as fit, then evened out: the narrowest width that still needs no more lines. */
export function breakLines(text: string, m: FontMetrics, size: number, maxW: number): string[] {
  const words = wordsOf(text)
  const best = greedy(words, m, size, maxW)
  let lo = maxW * 0.35
  let hi = maxW
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const g = greedy(words, m, size, mid)
    if (g.length <= best.length && g.every((l) => widthOf(l, m, size) <= maxW)) hi = mid
    else lo = mid
  }
  return greedy(words, m, size, hi)
}

interface Fitted { lines: string[]; size: number; cap: number; pitch: number; w: number; h: number }

/** The biggest text not above `cap` (px of a capital letter) that fits the box. */
function fit(text: string, m: FontMetrics, cap: number, maxW: number, maxLines: number, maxH: number, upper: boolean): Fitted {
  let c = cap
  for (;;) {
    const size = (c * m.upm) / m.cap
    const lines = breakLines(text, m, size, maxW)
    const pitch = upper ? c * 1.46 : Math.max(c * 1.62, size * 1.04)
    const w = Math.max(...lines.map((l) => widthOf(l, m, size)))
    const h = c + (lines.length - 1) * pitch
    if ((lines.length <= maxLines && w <= maxW && h <= maxH) || c <= 20) return { lines, size, cap: c, pitch, w, h }
    c *= 0.95
  }
}

// ─── Layers ──────────────────────────────────────────────────────────────────────────────────────
export type KitNode =
  | { t: 'svg'; svg: string; x: number; y: number; w: number; h: number }
  /** `clip` = the window the picture is seen through (a frame is drawn as three strips of itself). */
  | { t: 'img'; asset: string; x: number; y: number; w: number; h: number; clip?: { x: number; y: number; w: number; h: number }; cover?: boolean; motion?: boolean }
  | { t: 'rect'; x: number; y: number; w: number; h: number; color: string; r: number }
  | { t: 'text'; text: string; font: string; size: number; lh: number; color: string; x: number; y: number; w: number; align: 'left' | 'center'; stroke?: { w: number; color: string }; shadow?: string }

export interface KitLayer {
  id: string
  /** Where the layer sits on the format's canvas (px); its nodes are relative to this corner. */
  x: number; y: number; w: number; h: number
  /** Seconds; end 0 = until the end (and always for photos). */
  start: number; end: number
  motion: TextMotion
  nodes: KitNode[]
  /** The words this layer shows, for the check of the finished piece. */
  words?: string
}

export interface KitCanvas { width: number; height: number; safe: { top: number; bottom: number; side: number } }

const PAD = 30

/** The font of a reference: the library, the owner's upload, or the default. */
export function fontOf(ref: string, assets: KitAssets): { id: string; m: FontMetrics } {
  const lib = libraryFont(ref)
  if (lib) return { id: lib.id, m: lib.m }
  const own = assets[ref]
  if (own?.slot === 'font' && own.font) return { id: ref, m: own.font }
  const d = libraryFont(DEFAULT_KIT.text.heading) as (typeof FONT_LIBRARY)[number]
  return { id: d.id, m: d.m }
}

type Box = { x: number; y: number; w: number; h: number }

function textNodes(f: Fitted, o: { font: { id: string; m: FontMetrics }; color: string; align: 'left' | 'center'; x: number; y: number; w: number; stroke?: string; shadow?: boolean }): KitNode[] {
  const { m, id } = o.font
  const asc = (m.asc / m.upm) * f.size
  const lh = (m.asc + m.desc) / m.upm
  const nodes: KitNode[] = []
  const line = (text: string, i: number, extra: Partial<Extract<KitNode, { t: 'text' }>>): KitNode => ({
    t: 'text', text, font: id, size: r2(f.size), lh, color: o.color, x: r2(o.x), y: r2(o.y + f.cap + i * f.pitch - asc), w: r2(o.w), align: o.align, ...extra,
  })
  if (o.stroke) f.lines.forEach((l, i) => nodes.push(line(l, i, { color: o.stroke as string, stroke: { w: r2(f.cap * 0.2), color: o.stroke as string } })))
  const shadow = o.shadow ? `0 ${r2(f.cap * 0.05)}px ${r2(f.cap * 0.3)}px rgba(0,0,0,.55)` : undefined
  f.lines.forEach((l, i) => nodes.push(line(l, i, shadow ? { shadow } : {})))
  return nodes
}

const layer = (id: string, b: Box, start: number, end: number, motion: TextMotion, nodes: KitNode[], words?: string): KitLayer => ({
  id, x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h), start, end, motion, nodes, ...(words ? { words } : {}),
})

/**
 * The layers of one finished picture, bottom to top. `seconds` 0 = a photo (nothing moves and every
 * word of the slide shows). Words keep clear of the frame, the logo, the character and the strips the
 * platform's own buttons cover.
 */
export function layoutKit(kit: DesignKit, assets: KitAssets, cv: KitCanvas, o: { texts: OverlayText[]; seconds: number; slide?: number }): KitLayer[] {
  const W = cv.width
  const H = cv.height
  const video = o.seconds > 0
  const S = o.seconds
  const endCard = video && kit.end.kind !== 'none' && S >= END_SECONDS + 2
  const tEnd = endCard ? r2(S - END_SECONDS) : 0
  const until = (t: number) => (video && t < S - 0.05 ? t : 0)
  const texts = o.texts.filter((t) => t.slide === (o.slide ?? 1) || video)
  const out: KitLayer[] = []

  const [fs, ft, fb] = FRAME_INSET[kit.frame.kind]
  const side = Math.max(cv.safe.side * W, fs * W + 26)
  const area = { x: side, y: Math.max(cv.safe.top * H, ft * W + 26), w: W - 2 * side, h: 0 }
  area.h = H - Math.max(cv.safe.bottom * H, fb * W + 26) - area.y

  // Frame: over the picture, under the words.
  const drawn = kit.frame.kind === 'own' && kit.frame.asset ? assets[kit.frame.asset] : undefined
  if (drawn) out.push(layer('frame', { x: 0, y: 0, w: W, h: H }, 0, 0, 'none', frameStrips(drawn, W, H)))
  else if (kit.frame.kind !== 'none' && kit.frame.kind !== 'own') out.push(layer('frame', { x: 0, y: 0, w: W, h: H }, 0, 0, 'none', [{ t: 'svg', svg: frameSvg(kit.frame.kind, W, H, kit.frame.color), x: 0, y: 0, w: W, h: H }]))

  // Logo.
  const logoId = video && kit.logo.show === 'motion' && kit.logo.motion ? kit.logo.motion : kit.logo.still ?? (kit.logo.motion || null)
  const logo = logoId ? assets[logoId] : undefined
  let logoTop = 0
  let logoBottom = 0
  if (logo && logo.w > 0 && logo.h > 0) {
    let lw = (kit.logo.size / 100) * W
    let lh = (lw * logo.h) / logo.w
    const maxH = H * 0.16
    if (lh > maxH) { lw *= maxH / lh; lh = maxH }
    const p = kit.logo.place
    const pad = kit.logo.back === 'none' ? 0 : plateRoom(lw, lh)
    const x = p[1] === 'l' ? area.x + pad : p[1] === 'r' ? area.x + area.w - lw - pad : (W - lw) / 2
    const y = p[0] === 't' ? area.y + pad : area.y + area.h - lh - pad
    const start = video && kit.logo.when === 'end' ? r2(Math.max(0, (endCard ? tEnd : S) - 2.5)) : 0
    const end = video && kit.logo.when === 'start' ? r2(Math.min(2.5, S * 0.4)) : 0
    if (p[0] === 't') logoTop = lh + 2 * pad + 34
    else logoBottom = lh + 2 * pad + 34
    if (pad) out.push(logoPlate('logoBack', kit, { x, y, w: lw, h: lh }, pad, start, end, kit.logo.when === 'always' ? 'none' : 'fade'))
    out.push(layer('logo', { x, y, w: lw, h: lh }, start, end, kit.logo.when === 'always' ? 'none' : 'fade', [{ t: 'img', asset: logo.id, x: 0, y: 0, w: lw, h: lh, ...(logo.loop ? { motion: true } : {}) }]))
  }

  // Character as a sticker, standing at the bottom of the readable area.
  let stick: Box | null = null
  const ch = kit.character.asset && kit.character.mode === 'sticker' ? assets[kit.character.asset] : undefined
  if (ch && ch.w > 0) {
    let w = (kit.character.size / 100) * W
    let h = (w * ch.h) / ch.w
    const maxH = area.h * 0.55
    if (h > maxH) { w *= maxH / h; h = maxH }
    const sameSide = logoBottom > 0 && (kit.logo.place[1] === (kit.character.side === 'left' ? 'l' : 'r'))
    stick = { x: kit.character.side === 'left' ? area.x : area.x + area.w - w, y: area.y + area.h - h - (sameSide ? logoBottom : 0), w, h }
    out.push(layer('character', stick, video ? 0.15 : 0, 0, video ? 'pop' : 'none', [{ t: 'img', asset: ch.id, x: 0, y: 0, w, h }]))
  }

  const heading = fontOf(kit.text.heading, assets)
  const body = fontOf(kit.text.body, assets)
  const up = (s: string) => (kit.text.upper ? s.toLocaleUpperCase() : s)
  const motion: TextMotion = video ? kit.text.motion : 'none'
  const plated = ['box', 'lines', 'torn', 'ribbon', 'brush'].includes(kit.text.look)

  // Badge: the top corner the logo leaves free.
  let badgeH = 0
  const badge = texts.find((t) => t.role === 'badge')
  if (badge && kit.badge.kind !== 'none') {
    const own = kit.badge.kind === 'own' && kit.badge.asset ? assets[kit.badge.asset] : undefined
    const s = 0.215 * W
    const w = s
    const h = own ? Math.min(s * 1.2, (s * own.h) / own.w) : s
    const x = kit.logo.place === 'tr' && logo ? area.x : area.x + area.w - w
    const inner = own ? { w: w * 0.68, h: h * 0.46 } : kit.badge.kind === 'tag' ? { w: w * 0.66, h: h * 0.34 } : { w: w * 0.74, h: h * 0.44 }
    const f = fit(up(badge.text), heading.m, 40, inner.w, 2, inner.h, kit.text.upper)
    const color = own ? own.ink ?? kit.text.color : inkOn(kit.badge.color)
    const tx = kit.badge.kind === 'tag' ? w * 0.27 : (w - inner.w) / 2
    badgeH = h
    out.push(layer('badge', { x, y: area.y, w, h }, video ? Math.min(badge.start, Math.max(0, S - 2)) : 0, video ? until(badge.end) : 0, video ? 'pop' : 'none', [
      own ? { t: 'img', asset: own.id, x: 0, y: 0, w, h } : { t: 'svg', svg: badgeSvg(kit.badge.kind, s, kit.badge.color), x: 0, y: 0, w: s, h: s },
      ...textNodes(f, { font: heading, color, align: 'center', x: tx, y: (h - f.h) / 2, w: inner.w }),
    ], badge.text))
  }

  // Call to action: on the end card when there is one, otherwise a button in the readable area.
  const cta = texts.find((t) => t.role === 'cta')
  const button = (text: string, maxW: number, cap: number) => {
    const own = kit.button.kind === 'own' && kit.button.asset ? assets[kit.button.asset] : undefined
    const kind = kit.button.kind === 'own' ? 'none' : kit.button.kind
    const f = fit(text, body.m, cap, maxW * 0.74, 1, 999, false)
    let w = f.w * 1.05 + f.cap * 3.4
    let h = f.cap * 3.1
    if (own) { h = Math.max(h * 1.25, (f.w / 0.72) * (own.h / own.w)); w = (h * own.w) / own.h; if (w > maxW) { w = maxW; h = (w * own.h) / own.w } }
    if (kind === 'line' || kind === 'none') w = f.w * 1.05 + f.cap * 0.4
    const color = own ? own.ink ?? '#ffffff' : kind === 'line' ? kit.button.color : kind === 'none' ? (plated ? kit.text.back : kit.text.color) : inkOn(kit.button.color)
    const nodes: KitNode[] = []
    if (own) nodes.push({ t: 'img', asset: own.id, x: 0, y: 0, w, h })
    else if (kind !== 'none') nodes.push({ t: 'svg', svg: buttonSvg(kind, w, h, kit.button.color), x: 0, y: 0, w, h })
    const lift = kind === 'box' ? h * 0.045 : 0
    nodes.push(...textNodes(f, { font: body, color, align: 'center', x: 0, y: (h - f.cap) / 2 - lift, w, shadow: !own && (kind === 'line' || kind === 'none') }))
    return { w, h, nodes }
  }
  let ctaH = 0
  if (cta && !endCard) {
    // Beside the character when there is room, otherwise above it.
    const narrow = stick ? area.w - stick.w - 28 : area.w
    const beside = !stick || narrow >= area.w * 0.42
    const maxW = beside ? narrow : area.w
    const b = button(cta.text, maxW, 34)
    const left = stick && beside && kit.character.side === 'left' ? stick.x + stick.w + 28 : area.x
    const logoIn = logoBottom && !(kit.text.align === 'left' && kit.logo.place === 'br' && b.w + logoWidth(kit, logo, W) < area.w) ? logoBottom : 0
    const x = kit.text.align === 'center' ? left + (maxW - b.w) / 2 : left
    const y = (stick && !beside ? stick.y - 20 : area.y + area.h - logoIn) - b.h
    ctaH = area.y + area.h - y + 30
    out.push(layer('cta', { x, y, w: b.w, h: b.h }, video ? cta.start : 0, video ? until(cta.end) : 0, video ? (motion === 'words' ? 'rise' : motion) : 'none', b.nodes, cta.text))
  }

  // Headlines with the line under them.
  const heads = texts.filter((t) => t.role === 'headline')
  const subs = texts.filter((t) => t.role === 'sub')
  const blocks = heads.map((h) => ({ h: h as OverlayText | null, s: subs.find((s) => !video || (s.start < h.end - 0.3 && s.end > h.start + 0.3)) ?? null }))
  for (const s of subs) if (!blocks.some((b) => b.s === s)) blocks.push({ h: null, s })

  const place = kit.text.place
  const topUsed = Math.max(logoTop, badgeH ? badgeH + 30 : 0)
  const bottomBase = Math.max(ctaH, logoBottom)
  let col = { x: area.x, w: area.w }
  let bottomUsed = bottomBase
  if (stick && place === 'bottom') {
    const free = area.w - stick.w - 28
    if (free >= area.w * 0.5) col = { x: kit.character.side === 'left' ? stick.x + stick.w + 28 : area.x, w: free }
    else bottomUsed = Math.max(bottomBase, area.y + area.h - stick.y + 24)
  }
  const room = { y: area.y + topUsed, h: Math.max(200, area.h - topUsed - bottomUsed) }
  const capOf = { S: 50, M: 68, L: 90 }[kit.text.size]
  const own = kit.text.look === 'own' && kit.text.asset ? assets[kit.text.asset] : undefined

  blocks.forEach((b, i) => {
    const maxLines = H / W > 1.5 ? 4 : 3
    const pad = own ? { x: 0, y: 0 } : kit.text.look === 'torn' || kit.text.look === 'brush' ? { x: 0.75, y: 0.95 } : kit.text.look === 'ribbon' ? { x: 1.35, y: 0.62 } : plated ? { x: 0.55, y: 0.55 } : { x: 0, y: 0 }
    const text = b.h ? up(b.h.text) : ''
    let f: Fitted | null = null
    let plate: { w: number; h: number } | null = null
    if (b.h) {
      if (own) {
        // The words sit in the middle of the drawn plate, which keeps its proportions.
        const pw = col.w
        const ph = Math.min((pw * own.h) / own.w, room.h * 0.6)
        const w2 = (ph * own.w) / own.h
        f = fit(text, heading.m, capOf, w2 * 0.7, 3, ph * 0.5, kit.text.upper)
        const k = Math.min(1, Math.max(f.w / (w2 * 0.7), f.h / (ph * 0.5), 0.55))
        plate = { w: w2 * k, h: ph * k }
      } else {
        f = fit(text, heading.m, capOf, col.w - capOf * pad.x * 2, maxLines, room.h * 0.6, kit.text.upper)
        if (plated) plate = { w: f.w * 1.03 + f.cap * pad.x * 2, h: f.h + f.cap * pad.y * 2 }
      }
    }
    const s = b.s ? fit(b.s.text, body.m, Math.max(24, capOf * 0.44), col.w - (plated ? 40 : 0), 3, room.h * 0.3, false) : null
    const headH = plate ? plate.h : f ? f.h + (kit.text.upper ? 0 : f.cap * 0.3) : 0
    const subPlate = s && (plated || own) ? { w: s.w * 1.03 + s.cap * 1.5, h: s.h + s.cap * 1.5 } : null
    const subH = subPlate ? subPlate.h : s ? s.h + s.cap * 0.3 : 0
    const gap = f && s ? (plate ? 16 : capOf * 0.5) : 0
    const total = headH + gap + subH
    const y0 = place === 'top' ? room.y : place === 'bottom' ? room.y + room.h - total : room.y + (room.h - total) / 2
    const alignX = (w: number) => (kit.text.align === 'center' ? col.x + (col.w - w) / 2 : col.x)

    if (f && b.h) {
      const start = video ? b.h.start : 0
      const end = video ? until(b.h.end) : 0
      const w = plate ? plate.w : Math.min(col.w, f.w * 1.04)
      const x = alignX(w)
      const color = own ? own.ink ?? kit.text.color : kit.text.color
      const nodes: KitNode[] = []
      const P = PAD
      const ty = plate ? P + (plate.h - f.h) / 2 : P
      if (own && plate) nodes.push({ t: 'img', asset: own.id, x: P, y: P, w: plate.w, h: plate.h })
      else if (kit.text.look === 'box' && plate) nodes.push({ t: 'rect', x: P, y: P, w: plate.w, h: plate.h, color: kit.text.back, r: 10 })
      else if (kit.text.look === 'lines' && plate) {
        const px = f.cap * pad.x
        const lineH = Math.max(f.pitch + 1, f.cap * 1.9)
        f.lines.forEach((l, n) => {
          const lw = widthOf(l, heading.m, (f as Fitted).size) * 1.03 + px * 2
          nodes.push({ t: 'rect', x: P + (kit.text.align === 'center' ? ((plate as { w: number }).w - lw) / 2 : 0), y: ty + n * (f as Fitted).pitch - (lineH - (f as Fitted).cap) / 2, w: lw, h: lineH, color: kit.text.back, r: 8 })
        })
      } else if (plate && (kit.text.look === 'torn' || kit.text.look === 'ribbon' || kit.text.look === 'brush')) nodes.push({ t: 'svg', svg: plateSvg(kit.text.look, plate.w, plate.h, kit.text.back), x: P, y: P, w: plate.w, h: plate.h })
      const tx = P + (plate && kit.text.align === 'left' && !own && kit.text.look !== 'ribbon' ? f.cap * pad.x : 0)
      const inner = plate && (kit.text.align === 'center' || own || kit.text.look === 'ribbon') ? 'center' : kit.text.align
      const words = textNodes(f, { font: heading, color, align: inner, x: tx, y: ty, w: P + w - tx, stroke: kit.text.look === 'outline' ? kit.text.back : undefined, shadow: kit.text.look === 'shadow' })
      const box = { x: x - P, y: y0 - P, w: w + 2 * P, h: headH + 2 * P }
      if (motion === 'words') {
        if (nodes.length) out.push(layer(`plate${i}`, box, start, end, 'fade', nodes))
        const single = f
        let n = 0
        single.lines.forEach((l, li) => {
          const lw = widthOf(l, heading.m, single.size)
          let cx = tx + (inner === 'center' ? (P + w - tx - lw) / 2 : 0)
          for (const word of l.split(' ')) {
            const ww = widthOf(word, heading.m, single.size)
            const one = textNodes({ ...single, lines: [word] }, { font: heading, color, align: 'left', x: PAD, y: PAD, w: ww * 1.2, stroke: kit.text.look === 'outline' ? kit.text.back : undefined, shadow: kit.text.look === 'shadow' })
            const wb = { x: box.x + cx - PAD, y: box.y + ty + li * single.pitch - PAD, w: ww * 1.04 + 2 * PAD, h: single.cap * 1.35 + 2 * PAD }
            out.push(layer(`w${i}-${n}`, wb, r2(Math.min(start + n * 0.12, Math.max(start, (end || S) - 0.8))), end, 'pop', one, word.replace(/\u00a0/g, ' ')))
            cx += widthOf(`${word} `, heading.m, single.size)
            n++
          }
        })
      } else out.push(layer(`headline${i}`, box, start, end, motion, [...nodes, ...words], b.h.text))
    }
    if (s && b.s) {
      const w = subPlate ? subPlate.w : Math.min(col.w, s.w * 1.05)
      const nodes: KitNode[] = subPlate ? [{ t: 'rect', x: PAD, y: PAD, w: subPlate.w, h: subPlate.h, color: kit.text.back, r: 8 }] : []
      const tx = PAD + (subPlate && kit.text.align === 'left' ? s.cap * 0.75 : 0)
      nodes.push(...textNodes(s, { font: body, color: own ? inkOn(kit.text.back) : kit.text.color, align: kit.text.align, x: tx, y: PAD + (subPlate ? s.cap * 0.75 : 0), w: PAD + w - tx, shadow: !subPlate }))
      const start = video ? Math.max(b.s.start, b.h ? b.h.start + 0.2 : 0) : 0
      const end = video ? until(b.h ? Math.min(b.s.end, b.h.end) : b.s.end) : 0
      out.push(layer(`sub${i}`, { x: alignX(w) - PAD, y: y0 + headH + gap - PAD, w: w + 2 * PAD, h: subH + 2 * PAD }, r2(start), end, motion === 'words' ? 'fade' : motion, nodes, b.s.text))
    }
  })

  // The character never stands behind the words above it: it gets smaller instead.
  const figure = out.find((l) => l.id === 'character')
  if (figure && stick && place !== 'bottom') {
    const words = Math.max(area.y, ...out.filter((l) => /^(headline|plate|sub)/.test(l.id)).map((l) => l.y + l.h - PAD))
    const foot = stick.y + stick.h
    const k = Math.max(0.4, (foot - words - 18) / stick.h)
    if (k < 1) {
      const w = stick.w * k
      const h = stick.h * k
      Object.assign(figure, { x: r2(kit.character.side === 'left' ? stick.x : stick.x + stick.w - w), y: r2(foot - h), w: r2(w), h: r2(h), nodes: figure.nodes.map((n) => ({ ...n, w: r2(w), h: r2(h) })) })
    }
  }

  // End card: over everything, the logo and the call to action.
  if (endCard) {
    const endAsset = kit.end.kind === 'own' && kit.end.asset ? assets[kit.end.asset] : undefined
    out.push(layer('end', { x: 0, y: 0, w: W, h: H }, tEnd, 0, 'fade', [endAsset ? { t: 'img', asset: endAsset.id, x: 0, y: 0, w: W, h: H, cover: true } : { t: 'rect', x: 0, y: 0, w: W, h: H, color: kit.end.color, r: 0 }]))
    const cy = area.y + area.h / 2
    let y = cy
    if (logo) {
      let lw = W * 0.5
      let lh = (lw * logo.h) / logo.w
      if (lh > H * 0.24) { lw *= (H * 0.24) / lh; lh = H * 0.24 }
      const top = cy - (cta ? lh * 0.5 + 90 : lh / 2)
      const need = kit.logo.back !== 'none' && (endAsset || (lum(kit.end.color) > 0.4) !== (kit.logo.back === 'light'))
      if (need) out.push(logoPlate('endBack', kit, { x: (W - lw) / 2, y: top, w: lw, h: lh }, plateRoom(lw, lh), r2(tEnd + 0.15), 0, 'pop'))
      out.push(layer('endLogo', { x: (W - lw) / 2, y: top, w: lw, h: lh }, r2(tEnd + 0.15), 0, 'pop', [{ t: 'img', asset: logo.id, x: 0, y: 0, w: lw, h: lh, ...(logo.loop ? { motion: true } : {}) }]))
      y = top + lh + 70 + (need ? plateRoom(lw, lh) : 0)
    }
    if (cta) {
      const b = button(cta.text, area.w * 0.86, 42)
      out.push(layer('endCta', { x: (W - b.w) / 2, y: logo ? y : cy - b.h / 2, w: b.w, h: b.h }, r2(tEnd + 0.3), 0, 'pop', b.nodes, cta.text))
    }
  }
  return out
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

const plateRoom = (w: number, h: number) => Math.min(w, h) * 0.22 + 8
const logoPlate = (id: string, kit: DesignKit, b: Box, pad: number, start: number, end: number, motion: TextMotion): KitLayer =>
  layer(id, { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }, start, end, motion, [{ t: 'rect', x: 0, y: 0, w: b.w + 2 * pad, h: b.h + 2 * pad, color: BACK_COLOR[kit.logo.back], r: 16 }])

function logoWidth(kit: DesignKit, logo: KitAsset | undefined, W: number): number {
  return logo ? (kit.logo.size / 100) * W + 30 : 0
}

/** The words a finished piece must show (each once), read from the layers themselves. */
export function shownTexts(layers: KitLayer[], o: { texts: OverlayText[] }): string[] {
  const have = layers.map((l) => l.words ?? '').join(' ').replace(/\u00a0/g, ' ')
  return o.texts.filter((t) => t.text.split(' ').every((w) => have.includes(w))).map((t) => t.text)
}

// ─── Movement, as numbers both sides use ─────────────────────────────────────────────────────────
export const MOTION = { enter: ENTER, leave: LEAVE, rise: 46, popFrom: 0.72, popOver: 1.05 } as const

/** Opacity, shift (px) and scale of a layer at a time — the browser's keyframes and the test use this. */
export function motionAt(l: Pick<KitLayer, 'start' | 'end' | 'motion'>, t: number): { a: number; dy: number; k: number } {
  if (t < l.start || (l.end > 0 && t >= l.end)) return { a: 0, dy: 0, k: 1 }
  if (l.motion === 'none') return { a: 1, dy: 0, k: 1 }
  const p = Math.min(1, (t - l.start) / ENTER)
  const e = 1 - (1 - p) ** 3
  const leave = l.end > 0 ? Math.min(1, Math.max(0, (l.end - t) / LEAVE)) : 1
  const k = l.motion === 'pop' ? (p < 0.7 ? MOTION.popFrom + (MOTION.popOver - MOTION.popFrom) * (p / 0.7) : MOTION.popOver + (1 - MOTION.popOver) * ((p - 0.7) / 0.3)) : 1
  return { a: r2(Math.min(l.motion === 'pop' ? Math.min(1, p * 2) : e, leave)), dy: l.motion === 'rise' ? r2((1 - e) * MOTION.rise) : 0, k: Math.round(k * 1000) / 1000 }
}

/** What the render model is told when our layer carries the words. */
export function kitPromptNote(kit: DesignKit, assets: KitAssets, o: { characterRef?: boolean }): string {
  const where = { top: 'the upper third', middle: 'the middle', bottom: 'the lower third' }[kit.text.place]
  const lines = [
    'On-screen text: none. Do not show any words, letters, numbers, captions, buttons, frames or logos; they are added afterwards.',
    `Composition: keep ${where} calm and uncluttered, because the title is placed there${kit.end.kind !== 'none' ? '; the last two seconds are covered by an end card, so nothing important may happen there' : ''}.`,
  ]
  if (o.characterRef && kit.character.asset && assets[kit.character.asset]) lines.push('Character: the LAST reference picture shows the brand\'s own drawn character. Put this character into the scene as a living part of it, with exactly the same shape, colours and proportions in every shot.')
  return lines.join('\n')
}
