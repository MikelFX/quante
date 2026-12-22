// Content Creator — what the editor does to a kit: add, move, resize, turn, group, order, snap, and
// put a ready design into the owner's brand kit. Pure (tested in __tests__/creator-editor.test.mjs):
// the canvas only reports the pointer, everything that changes a design is here.
import { LAYER_MAX, NO_BACK, TEXT_ROLES, colorOf, contrast, fontRef, lum, mapColors, normalizeKit, type Box, type DesignKit, type KitAssets, type Layer, type Paint, type TextLayer, type TextRole } from './kit.ts'
import type { ShapeKind } from './kit-svg.ts'
import { boxFor, boxFrom, isTall, rectOf, roomFor, type KitCanvas, type KitLayer, type Rect } from './kit-layout.ts'

type Size = Pick<KitCanvas, 'width' | 'height'>
const r2 = (n: number) => Math.round(n * 100) / 100
const rad = (d: number) => (d * Math.PI) / 180
export const turned = (x: number, y: number, deg: number): [number, number] => { const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))]; return [x * c - y * s, x * s + y * c] }

// ─── Finding ─────────────────────────────────────────────────────────────────────────────────────
export const layerOf = (k: DesignKit, id: string) => k.layers.find((l) => l.id === id)
/** The layer and everything it is joined with. */
export function groupOf(k: DesignKit, id: string): string[] {
  const l = layerOf(k, id)
  return !l ? [] : l.group ? k.layers.filter((x) => x.group === l.group).map((x) => x.id) : [id]
}
/** Something that fills the picture (a shade, a card, a frame): picked by a click, never by dragging. */
export const isBackdrop = (l: Layer) => l.kind === 'frame' || (l.kind !== 'text' && l.tall.w >= 99 && (l.tall.h >= 50 || l.kind === 'image'))
export const canMove = (l: Layer) => !l.lock && l.kind !== 'frame' && !(l.tall.w >= 99 && l.tall.h >= 170)

export const edit = (k: DesignKit, ids: readonly string[], f: (l: Layer) => Layer): DesignKit => ({ ...k, layers: k.layers.map((l) => (ids.includes(l.id) ? f(l) : l)) })

// ─── Adding, removing, order ─────────────────────────────────────────────────────────────────────
function freshIds(k: DesignKit): (hint: string) => string {
  const taken = new Set(k.layers.flatMap((l) => [l.id, l.group]))
  let n = k.layers.length
  return (hint) => {
    const h = hint.replace(/[^a-z]/gi, '').slice(0, 6) || 'l'
    let id = ''
    do id = `${h}${++n}`
    while (taken.has(id))
    taken.add(id)
    return id
  }
}

/** Puts layers on top of the design under new names; several of them become one group. null = full. */
export function addLayers(k: DesignKit, layers: readonly Layer[], at?: { x: number; y: number } | null): { kit: DesignKit; ids: string[] } | null {
  if (!layers.length || k.layers.length + layers.length > LAYER_MAX) return null
  const next = freshIds(k)
  const ids = new Map(layers.map((l) => [l.id, next(l.id)]))
  const group = layers.length > 1 ? next('g') : ''
  let made = layers.map((l): Layer => ({ ...l, id: ids.get(l.id) as string, group, ...(l.kind === 'text' ? { under: l.under ? ids.get(l.under) ?? null : null } : {}) } as Layer))
  if (at) {
    const mid = middle(made.filter(canMove).map((l) => l.tall))
    if (mid) made = made.map((l) => (canMove(l) ? { ...l, tall: { ...l.tall, x: r2(l.tall.x + at.x - mid.x), y: r2(l.tall.y + at.y - mid.y) }, post: null } : l))
  }
  return { kit: { ...k, layers: [...k.layers, ...made] }, ids: made.map((l) => l.id) }
}
function middle(b: Box[]): { x: number; y: number } | null {
  if (!b.length) return null
  // Heights are in % of the width: on the tall picture one of them is 9/16 of a % of the height.
  const k = 1080 / 1920
  const [x0, x1] = [Math.min(...b.map((q) => q.x - q.w / 2)), Math.max(...b.map((q) => q.x + q.w / 2))]
  const [y0, y1] = [Math.min(...b.map((q) => q.y - (q.h * k) / 2)), Math.max(...b.map((q) => q.y + (q.h * k) / 2))]
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}
export const removeLayers = (k: DesignKit, ids: readonly string[]): DesignKit => ({ ...k, layers: k.layers.filter((l) => !ids.includes(l.id)).map((l) => (l.kind === 'text' && l.under && ids.includes(l.under) ? { ...l, under: null } : l)) })
export function duplicate(k: DesignKit, ids: readonly string[]): { kit: DesignKit; ids: string[] } | null {
  const copy = k.layers.filter((l) => ids.includes(l.id)).map((l): Layer => ({ ...l, tall: { ...l.tall, x: r2(l.tall.x + 4), y: r2(l.tall.y + 2.5) }, post: l.post && { ...l.post, x: r2(l.post.x + 4), y: r2(l.post.y + 3) } }))
  return addLayers(k, copy)
}
export type Order = 'front' | 'up' | 'down' | 'back'
/** Moves layers in the pile; what belongs together stays together. */
export function reorder(k: DesignKit, ids: readonly string[], to: Order): DesignKit {
  const mine = k.layers.filter((l) => ids.includes(l.id))
  const rest = k.layers.filter((l) => !ids.includes(l.id))
  if (!mine.length || !rest.length) return k
  // How many of the others are under the topmost of ours.
  const top = k.layers.reduce((a, l, i) => (ids.includes(l.id) ? i : a), 0)
  const below = k.layers.slice(0, top).filter((l) => !ids.includes(l.id)).length
  const at = to === 'front' ? rest.length : to === 'back' ? 0 : Math.min(rest.length, Math.max(0, below + (to === 'up' ? 1 : -1)))
  return { ...k, layers: [...rest.slice(0, at), ...mine, ...rest.slice(at)] }
}
export function join(k: DesignKit, ids: readonly string[]): DesignKit {
  if (ids.length < 2) return k
  const group = freshIds(k)('g')
  // Joined layers lie next to each other in the pile, at the height of the topmost one.
  const top = k.layers.reduce((a, l, i) => (ids.includes(l.id) ? i : a), 0)
  const mine = k.layers.filter((l) => ids.includes(l.id)).map((l) => ({ ...l, group }))
  return { ...k, layers: [...k.layers.slice(0, top + 1).filter((l) => !ids.includes(l.id)), ...mine, ...k.layers.slice(top + 1)] }
}
export const split = (k: DesignKit, ids: readonly string[]): DesignKit => edit(k, ids, (l) => ({ ...l, group: '' }))

// ─── Places ──────────────────────────────────────────────────────────────────────────────────────
export const placeOf = (l: Layer, cv: Size): Rect => rectOf(boxFor(l, isTall(cv)), cv)
/** A new place on the format one is looking at; the other format keeps its own if it has one. */
export const setPlace = (l: Layer, cv: Size, q: Rect): Layer => (isTall(cv) ? { ...l, tall: boxFrom(q, cv) } : { ...l, post: boxFrom(q, cv) })

/** The rectangle around turned rectangles, standing straight. */
export function around(rects: readonly Rect[]): Rect {
  const pts = rects.flatMap((q) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => { const [x, y] = turned((a * q.w) / 2, (b * q.h) / 2, q.r); return [q.x + q.w / 2 + x, q.y + q.h / 2 + y] }))
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, r: 0 }
}

export type Handle = 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w'
const SIDE: Record<Handle, [number, number]> = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] }
const MIN = 14
/** The rectangle after its handle was pulled by (dx, dy) px: corners keep the shape, sides stretch it,
 *  the opposite side stays where it is also when the thing is turned. */
export function pull(q: Rect, h: Handle, dx: number, dy: number): Rect {
  const [sx, sy] = SIDE[h]
  const [lx, ly] = turned(dx, dy, -q.r)
  let [w, hh] = [q.w, q.h]
  if (sx && sy) {
    // Along the diagonal: how far the pointer went in its direction.
    const d = Math.hypot(q.w, q.h)
    const k = Math.max(MIN / Math.min(q.w, q.h), 1 + (lx * sx * q.w + ly * sy * q.h) / (d * d))
    ;[w, hh] = [q.w * k, q.h * k]
  } else {
    if (sx) w = Math.max(MIN, q.w + lx * sx)
    if (sy) hh = Math.max(MIN, q.h + ly * sy)
  }
  const [mx, my] = turned((sx * (w - q.w)) / 2, (sy * (hh - q.h)) / 2, q.r)
  return { x: q.x + q.w / 2 + mx - w / 2, y: q.y + q.h / 2 + my - hh / 2, w, h: hh, r: q.r }
}

/** A layer `k` times as big: words, corners and outlines grow with it. */
function grow(l: Layer, k: number): Layer {
  if (l.kind === 'text') return { ...l, cap: r2(Math.min(420, Math.max(14, l.cap * k))) }
  return l
}
/** One layer pulled by a handle. */
export function resizeLayer(l: Layer, cv: Size, from: Rect, h: Handle, dx: number, dy: number): Layer {
  const q = pull(from, h, dx, dy)
  const next = setPlace(l, cv, q)
  return h.length === 2 ? grow(next, q.w / from.w) : next
}
/** Several layers pulled by a corner of the rectangle around them. */
export function resizeMany(k: DesignKit, cv: Size, from: ReadonlyMap<string, Rect>, h: Handle, dx: number, dy: number): DesignKit {
  const all = around([...from.values()])
  const q = pull(all, h, dx, dy)
  const f = q.w / all.w
  const orig = new Map(k.layers.map((l) => [l.id, l]))
  return edit(k, [...from.keys()], (l) => {
    const r = from.get(l.id) as Rect
    const [cx, cy] = [q.x + (r.x + r.w / 2 - all.x) * f, q.y + (r.y + r.h / 2 - all.y) * f]
    return grow(setPlace(orig.get(l.id) as Layer, cv, { x: cx - (r.w * f) / 2, y: cy - (r.h * f) / 2, w: r.w * f, h: r.h * f, r: r.r }), f)
  })
}
export const moveMany = (k: DesignKit, cv: Size, from: ReadonlyMap<string, Rect>, dx: number, dy: number): DesignKit =>
  edit(k, [...from.keys()], (l) => { const r = from.get(l.id) as Rect; return setPlace(l, cv, { ...r, x: r.x + dx, y: r.y + dy }) })
/** Turns layers by `deg` around the middle of all of them. */
export function turnMany(k: DesignKit, cv: Size, from: ReadonlyMap<string, Rect>, deg: number): DesignKit {
  const all = from.size > 1 ? around([...from.values()]) : [...from.values()][0]
  const [mx, my] = [all.x + all.w / 2, all.y + all.h / 2]
  return edit(k, [...from.keys()], (l) => {
    const r = from.get(l.id) as Rect
    const [x, y] = turned(r.x + r.w / 2 - mx, r.y + r.h / 2 - my, deg)
    const to = ((((r.r + deg + 180) % 360) + 360) % 360) - 180
    return setPlace(l, cv, { ...r, x: mx + x - r.w / 2, y: my + y - r.h / 2, r: r2(to) })
  })
}
/** Two fingers: bigger by `f`, turned by `deg` and moved, all around the middle of the things. */
export function pinchMany(k: DesignKit, cv: Size, from: ReadonlyMap<string, Rect>, f: number, deg: number, dx: number, dy: number): DesignKit {
  const all = from.size > 1 ? around([...from.values()]) : [...from.values()][0]
  const [mx, my] = [all.x + all.w / 2, all.y + all.h / 2]
  return edit(k, [...from.keys()], (l) => {
    const r = from.get(l.id) as Rect
    const [x, y] = turned((r.x + r.w / 2 - mx) * f, (r.y + r.h / 2 - my) * f, deg)
    const to = ((((r.r + deg + 180) % 360) + 360) % 360) - 180
    return grow(setPlace(l, cv, { x: mx + dx + x - (r.w * f) / 2, y: my + dy + y - (r.h * f) / 2, w: r.w * f, h: r.h * f, r: r2(to) }), f)
  })
}
/** Words that hang under other words stand by themselves once they are moved without them. */
export const detach = (k: DesignKit, ids: readonly string[], drawn: ReadonlyMap<string, Rect>, cv: Size): DesignKit =>
  edit(k, ids, (l) => (l.kind === 'text' && l.under && !ids.includes(l.under) ? setPlace({ ...l, under: null }, cv, drawn.get(l.id) ?? placeOf(l, cv)) : l))

/** Words are drawn with this much air around them; one points at the words, not at the air. */
const AIR = 24
/** Which layer is under a point of the picture (px of the format): the topmost thing drawn there, and
 *  a shade or a frame over the whole picture only when there is nothing else. `reach` = how close is
 *  close enough for a thin line. */
export function hitAt(k: DesignKit, drawn: readonly KitLayer[], x: number, y: number, t: number, seconds: number, reach: number): string | null {
  let far: string | null = null
  for (let i = drawn.length - 1; i >= 0; i--) {
    const d = drawn[i]
    const l = layerOf(k, d.src)
    if (!l || (seconds && (t < d.start || (d.end && t >= d.end)))) continue
    const air = l.kind === 'text' && Math.min(d.w, d.h) > AIR * 2.6 ? AIR : 0
    const [px, py] = turned(x - d.x - d.w / 2, y - d.y - d.h / 2, -d.r)
    const [hw, hh] = [Math.max(reach, d.w / 2 - air), Math.max(reach, d.h / 2 - air)]
    if (Math.abs(px) > hw || Math.abs(py) > hh) continue
    if (isBackdrop(l) || l.lock) { far ??= l.id; continue }
    return l.id
  }
  return far
}
/** Turning stops at the straight angles. */
export const snapAngle = (deg: number) => { const n = Math.round(deg / 45) * 45; return Math.abs(deg - n) < 4 ? n : Math.round(deg) }

// ─── Snapping ────────────────────────────────────────────────────────────────────────────────────
export interface Guide { x?: number; y?: number }
/** How far to shift a moving rectangle so that it lines up with the picture or with something else. */
export function snap(q: Rect, others: readonly Rect[], cv: KitCanvas, reach: number): { dx: number; dy: number; guides: Guide[] } {
  const [W, H] = [cv.width, cv.height]
  const xs = [W / 2, cv.safe.side * W, W - cv.safe.side * W, 0, W]
  const ys = [H / 2, cv.safe.top * H, H - cv.safe.bottom * H, 0, H]
  for (const o of others) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h) }
  const best = (mine: number[], lines: number[]) => {
    let hit: { d: number; at: number } | null = null
    for (const l of lines) for (const m of mine) { const d = l - m; if (Math.abs(d) <= reach && (!hit || Math.abs(d) < Math.abs(hit.d) - 0.01)) hit = { d, at: l } }
    return hit
  }
  const x = best([q.x + q.w / 2, q.x, q.x + q.w], xs)
  const y = best([q.y + q.h / 2, q.y, q.y + q.h], ys)
  return { dx: x?.d ?? 0, dy: y?.d ?? 0, guides: [...(x ? [{ x: x.at }] : []), ...(y ? [{ y: y.at }] : [])] }
}
export type Align = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom'
/** Lines the picked things up with the readable part of the picture. */
export function align(k: DesignKit, cv: KitCanvas, from: ReadonlyMap<string, Rect>, to: Align): DesignKit {
  const q = around([...from.values()])
  const [l, r, t, b] = [cv.safe.side * cv.width, cv.width * (1 - cv.safe.side), cv.safe.top * cv.height, cv.height * (1 - cv.safe.bottom)]
  const dx = to === 'left' ? l - q.x : to === 'right' ? r - q.x - q.w : to === 'centre' ? cv.width / 2 - q.x - q.w / 2 : 0
  const dy = to === 'top' ? t - q.y : to === 'bottom' ? b - q.y - q.h : to === 'middle' ? cv.height / 2 - q.y - q.h / 2 : 0
  return moveMany(k, cv, from, dx, dy)
}

// ─── Words ───────────────────────────────────────────────────────────────────────────────────────
/** Room for the words at their full size: the box grows and shrinks with what is written, from the
 *  side the words hang on. */
export function fitBox(k: DesignKit, l: TextLayer, assets: KitAssets): TextLayer {
  const room = roomFor({ ...l, font: fontRef(k, l.font) }, l.text, assets)
  if (!room) return l
  const move = (b: Box, H: number): Box => { const d = ((room.h - b.h) / 2) * (1080 / H) * (l.valign === 'top' ? 1 : l.valign === 'bottom' ? -1 : 0); return b.r ? { ...b, h: room.h } : { ...b, h: room.h, y: r2(b.y + d) } }
  return { ...l, rows: Math.max(l.rows, room.rows), tall: move(l.tall, 1920), post: l.post && move(l.post, 1350) }
}
/** Words one writes on the canvas are the design's own from then on: the same on every piece. */
export function writeText(k: DesignKit, id: string, text: string, assets: KitAssets): DesignKit {
  const l = layerOf(k, id)
  if (l?.kind !== 'text') return k
  const fixed = (x: Layer): Layer => (l.role !== 'own' && x.follow === l.role ? { ...x, follow: null } : x)
  const last = !k.layers.some((x) => x.id !== id && x.kind === 'text' && x.role === l.role && l.role !== 'own')
  const out = last ? { ...k, layers: k.layers.map(fixed) } : k
  return edit(out, [id], (x) => {
    const t: TextLayer = { ...(x as TextLayer), role: 'own', text, follow: null }
    return t.under ? t : fitBox(k, t, assets)
  })
}
/** Back to words written for each piece. */
export const giveRole = (k: DesignKit, id: string, role: TextRole): DesignKit => edit(k, [id], (l) => (l.kind === 'text' ? { ...l, role, text: '', follow: role, rows: Math.max(l.rows, role === 'headline' ? 3 : role === 'sub' ? 2 : 1) } : l))
export const roleOf = (l: Layer): TextRole | null => (l.kind === 'text' && l.role !== 'own' ? l.role : null)
export { TEXT_ROLES }

// ─── The brand kit ───────────────────────────────────────────────────────────────────────────────
export interface Brand { colors: string[]; fonts: [string, string]; logo: string | null; moving: string | null }
export const brandOf = (k: DesignKit): Brand => ({ colors: k.colors, fonts: k.fonts, logo: k.logo, moving: k.moving })

const sat = (c: string) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const [a, b] = [Math.max(...v), Math.min(...v)]; return a ? (a - b) / a : 0 }
const mixed = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`
type Part = 'dark' | 'light' | 'accent'
/** What a colour does in a design: something dark to stand on, something light, or the one that shines. */
export const partOf = (c: string): Part => { const l = lum(c); return l < 0.09 || (l < 0.16 && sat(c) < 0.45) ? 'dark' : l > 0.72 && sat(c) < 0.45 ? 'light' : l > 0.6 && sat(c) < 0.16 ? 'light' : 'accent' }

/** The brand's colours with a dark and a light one to work with: made from its own when it has none. */
export function workColors(colors: readonly string[]): string[] {
  // Its own colours stay where they are: layers point at them by their place.
  const list = colors.slice(0, 8)
  const base = list.find((c) => partOf(c) === 'accent') ?? list[0] ?? '#ff5e24'
  if (!list.some((c) => partOf(c) === 'dark')) list.push(mixed(base, '#0d0c0b', 0.86))
  if (!list.some((c) => partOf(c) === 'light')) list.push(mixed(base, '#ffffff', 0.93))
  return list.slice(0, 8)
}
/** Which colour of `to` stands in for each colour of `from`. */
export function matchColors(from: readonly string[], to: readonly string[]): number[] {
  const at = (p: Part) => to.map((c, i) => ({ c, i })).filter((x) => partOf(x.c) === p)
  const [dark, light, accent] = [at('dark').sort((a, b) => lum(a.c) - lum(b.c)), at('light').sort((a, b) => lum(b.c) - lum(a.c)), at('accent')]
  const n: Record<Part, number> = { dark: 0, light: 0, accent: 0 }
  return from.map((c) => {
    const p = partOf(c)
    const list = p === 'dark' ? dark : p === 'light' ? light : accent.length ? accent : n.accent % 2 ? light : dark
    if (!list.length) return 0
    return list[n[p]++ % list.length].i
  })
}
/** Layers drawn in one set of colours, in the colours of this design. */
export function recolour(layers: Layer[], from: readonly string[], to: readonly string[]): Layer[] {
  const m = matchColors(from, to)
  const kit = { colors: [...from], layers, back: NO_BACK } as DesignKit
  return mapColors(kit, (c) => (c[0] === '@' ? `@${m[Number(c[1])] ?? 0}` : c)).layers
}

/** Shapes words can stand on. */
const SOLID: ShapeKind[] = ['rect', 'ellipse', 'diamond', 'burst', 'blob', 'bubble', 'half', 'torn', 'brush', 'tape', 'heart', 'star']

/** A ready design in the owner's own brand: their colours in the same parts, their fonts, their logo,
 *  and words that can still be read wherever they stand on a colour. */
export function inBrand(t: DesignKit, b: Brand): DesignKit {
  const colors = workColors(b.colors)
  const kit: DesignKit = { ...t, colors, fonts: b.fonts, logo: b.logo, moving: b.moving, layers: recolour(t.layers, t.colors, colors) }
  const hex = (c: string) => colorOf(kit, c)
  const under = (l: TextLayer, i: number): Paint | null => {
    if (!['none', 'underline'].includes(l.plate.kind)) return l.plate.fill
    const s = kit.layers.slice(0, i).filter((x) => x.kind === 'shape' && SOLID.includes(x.shape) && x.fill.oa > 70 && (x.fill.b === null || x.fill.ob > 70) && x.time.a === l.time.a && Math.abs(x.tall.x - l.tall.x) < x.tall.w / 2 && Math.abs(x.tall.y - l.tall.y) * 1.78 < x.tall.h / 2).pop()
    return s?.kind === 'shape' ? s.fill : null
  }
  const best = (on: string) => `@${colors.map((c, i) => ({ i, k: contrast(c, on) })).sort((x, y) => y.k - x.k)[0].i}`
  return {
    ...kit,
    layers: kit.layers.map((l, i): Layer => {
      if (l.kind !== 'text') return l
      const on = under(l, i)
      // A strong outline carries the words on any colour.
      if (!on || (l.outline.w >= 20 && contrast(hex(l.fill.a), hex(l.outline.c)) >= 3)) return l
      const c = hex(on.a)
      const accent = contrast(hex(l.accent.c), c) >= 2.2 ? l.accent : { ...l.accent, mode: 'none' as const }
      return { ...l, accent, ...(contrast(hex(l.fill.a), c) >= 4 ? {} : { fill: { ...l.fill, a: best(c), b: null } }) }
    }),
  }
}

// ─── One's own elements ──────────────────────────────────────────────────────────────────────────
/** Layers kept apart from a design, with the colours and fonts they were made in. */
export interface Look { colors: string[]; fonts: [string, string]; layers: Layer[] }
export const lookOf = (k: DesignKit, ids: readonly string[]): Look => ({ colors: k.colors, fonts: k.fonts, layers: k.layers.filter((l) => ids.includes(l.id)).map((l): Layer => (l.kind === 'text' && l.under && !ids.includes(l.under) ? { ...l, under: null } : l)) })
/** An own element from the browser, cleaned like a kit is; null = nothing to keep. */
export function cleanLook(raw: unknown, assets: KitAssets): Look | null {
  const k = normalizeKit({ ...(raw && typeof raw === 'object' ? raw : {}), v: 2 }, assets)
  return k.layers.length && k.colors.length ? { colors: k.colors, fonts: k.fonts, layers: k.layers } : null
}
/** The same layers in another design: what is the same there stays tied to the brand, the rest keeps its look. */
export function lookLayers(look: Look, k: DesignKit): Layer[] {
  const same = (c: string) => (c[0] !== '@' || k.colors[Number(c[1])] === look.colors[Number(c[1])] ? c : look.colors[Number(c[1])] ?? '#000000')
  return mapColors({ ...k, layers: look.layers }, same).layers.map((l): Layer => {
    const i = l.kind === 'text' ? (['@0', '@1'] as string[]).indexOf(l.font) : -1
    return l.kind === 'text' && i >= 0 && k.fonts[i] !== look.fonts[i] ? { ...l, font: look.fonts[i] } : l
  })
}
/** Puts the picked layers with their middle on a point of the picture (px). */
export function centreOn(k: DesignKit, ids: readonly string[], cv: Size, x: number, y: number): DesignKit {
  const from = new Map(k.layers.filter((l) => ids.includes(l.id) && canMove(l) && !(l.kind === 'text' && l.under)).map((l) => [l.id, placeOf(l, cv)]))
  if (!from.size) return k
  const q = around([...from.values()])
  return moveMany(k, cv, from, x - q.x - q.w / 2, y - q.y - q.h / 2)
}

// ─── Pictures drawn by AI ────────────────────────────────────────────────────────────────────────
/** A place waiting for a picture that is being drawn. */
export interface Awaited { layer: string; asset: string }
/** Gives waiting places back what they showed before (an empty one keeps waiting). */
export function awaiting(before: DesignKit, k: DesignKit, assets: KitAssets): { kit: DesignKit; list: Awaited[] } {
  const list: Awaited[] = []
  const layers = k.layers.map((l): Layer => {
    if (l.kind !== 'image' || !l.asset || !/^[0-9a-f-]{36}$/.test(l.asset) || assets[l.asset]) return l
    const was = layerOf(before, l.id)
    if (was?.kind === 'image' && was.asset === l.asset) return l
    list.push({ layer: l.id, asset: l.asset })
    return was?.kind === 'image' && was.asset ? { ...l, asset: was.asset } : l
  })
  return { kit: list.length ? { ...k, layers } : k, list }
}
/** The picture is there (its size decides how tall the place is), or null = it could not be drawn. */
export function arrivedPicture(k: DesignKit, a: Awaited, file: { w: number; h: number } | null): DesignKit {
  const l = layerOf(k, a.layer)
  if (l?.kind !== 'image') return k
  if (!file) return l.asset === a.asset ? removeLayers(k, [l.id]) : k
  const fit = (b: Box): Box => { const s = Math.min(b.w / file.w, b.h / file.h); return { ...b, w: r2(file.w * s), h: r2(file.h * s) } }
  const whole = l.cover || l.mask !== 'none' || !(file.w > 0) || !(file.h > 0)
  return edit(k, [l.id], () => ({ ...l, asset: a.asset, moving: null, ...(whole ? {} : { tall: fit(l.tall), post: l.post && fit(l.post) }) }))
}
