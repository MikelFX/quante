'use client'

// Content Creator editor — the picture one builds on. It draws exactly what the finished file will
// hold (Drawn + putPose from KitPreview) and turns the pointer into changes of the design: pick, move,
// resize, turn, two fingers. What a change does is worked out in lib/creator/kit-edit.ts.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { pictureOf, type DesignKit, type ImageLayer } from '@/lib/creator/kit'
import { around, canMove, detach, groupOf, hitAt, isBackdrop, layerOf, moveMany, pinchMany, placeOf, resizeLayer, resizeMany, snap, snapAngle, turnMany, type Guide, type Handle } from '@/lib/creator/kit-edit'
import { spanAt, type KitCanvas, type KitLayer, type Rect } from '@/lib/creator/kit-layout'
import { Drawn, Filters, Ground, KitFonts, fontsIn, putPose, type Backdrop, type PreviewAssets } from '../KitPreview'
import type { Change } from './state'

const CORNERS: Handle[] = ['nw', 'ne', 'se', 'sw']
const SIDES: Handle[] = ['n', 'e', 's', 'w']
type Gesture = { at: [number, number]; base: DesignKit; from: Map<string, Rect>; key: string; moved: boolean } & (
  | { kind: 'move'; hit: string; again: boolean }
  | { kind: 'size'; h: Handle }
  | { kind: 'turn'; mid: [number, number]; a0: number }
  | { kind: 'pinch'; d0: number; a0: number; mid: [number, number] }
  | { kind: 'net' }
)
let gestures = 0

/** An image layer still waiting for its picture. */
export const isEmpty = (k: DesignKit, l: ImageLayer, assets: PreviewAssets) => { const p = pictureOf(k, l); const id = p.asset ?? p.moving; return !l.scene && !(id && (id.startsWith('s-') || assets[id])) }

export function Canvas({ kit, assets, cv, layers, seconds, t, moving, bg, sel, onSel, onChange, onAgain, words, overlay, cover, dropping, reach = 12, boardRef }: {
  kit: DesignKit; assets: PreviewAssets; cv: KitCanvas; layers: KitLayer[]; seconds: number; t: number; moving: boolean; bg: Backdrop | null
  sel: string[]; onSel: (ids: string[]) => void; onChange: Change
  /** A second click on what is already picked: write, or change the picture. */
  onAgain: (id: string) => void
  words: { label: string; photo: string; logo: string; turn: string; drawing: string }
  /** Drawn next to the picked thing, in px of the screen inside the canvas area. */
  overlay?: (r: { x: number; y: number; w: number; h: number; W: number; H: number }) => ReactNode
  /** Lies over the whole picture and takes the pointer instead of it (drawing by hand). */
  cover?: (r: { k: number; x: number; y: number }) => ReactNode
  dropping?: boolean; reach?: number; boardRef: RefObject<HTMLDivElement | null>
}) {
  const area = useRef<HTMLDivElement>(null)
  const board = boardRef
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ W: 0, H: 0 })
  const [guides, setGuides] = useState<Guide[]>([])
  const [net, setNet] = useState<Rect | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const fingers = useRef(new Map<number, [number, number]>())

  useEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ W: el.clientWidth, H: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // On a computer the tools of the picked thing lie above the picture, so it starts under them.
  const [side, top, bottom] = size.W < 700 ? [14, 14, 14] : [46, 78, 30]
  const k = Math.max(0.05, Math.min((size.W - side * 2) / cv.width, (size.H - top - bottom) / cv.height))
  const [ox, oy] = [(size.W - cv.width * k) / 2, top + (size.H - top - bottom - cv.height * k) / 2]

  // Pictures still to be put in, drawn as dashed places that can be picked like anything else.
  const ghosts = useMemo<KitLayer[]>(() => kit.layers.flatMap((l) => {
    if (l.kind !== 'image' || l.hide || !isEmpty(kit, l, assets) || (l.on === 'video' && !seconds) || (l.on === 'photo' && !!seconds)) return []
    const box = placeOf(l, cv)
    const s = seconds ? spanAt(l.time, seconds) : { start: 0, end: 0 }
    return [{ id: `~${l.id}`, src: l.id, ...box, box, o: 1, ...s, anim: l.anim, nodes: [] }]
  }), [kit, assets, cv, seconds])
  const hits = useMemo(() => [...layers, ...ghosts], [layers, ghosts])
  const drawn = useMemo(() => new Map(hits.map((l) => [l.src, l.box])), [hits])
  const place = (id: string) => { const l = layerOf(kit, id); return drawn.get(id) ?? (l ? placeOf(l, cv) : { x: 0, y: 0, w: 0, h: 0, r: 0 }) }

  useLayoutEffect(() => { if (stage.current) putPose(stage.current, layers, cv, seconds, t, !moving) }, [layers, cv, seconds, t, moving])

  const at = (e: { clientX: number; clientY: number }): [number, number] => { const b = board.current!.getBoundingClientRect(); return [(e.clientX - b.left) / k, (e.clientY - b.top) / k] }
  const begin = (ids: string[], p: [number, number]) => {
    const free = ids.filter((id) => { const l = layerOf(kit, id); return l && canMove(l) })
    const base = detach(kit, free, drawn, cv)
    // Words hanging under words that move too are carried by them.
    const own = free.filter((id) => { const l = layerOf(base, id); return !(l?.kind === 'text' && l.under) })
    return { at: p, base, from: new Map(own.map((id) => [id, place(id)])), key: `!g${++gestures}`, moved: false }
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button > 0) return
    const p = at(e)
    fingers.current.set(e.pointerId, p)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (fingers.current.size === 2 && sel.length) {
      const [a, b] = [...fingers.current.values()]
      gesture.current = { ...begin(sel, p), kind: 'pinch', d0: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), a0: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
      return
    }
    if (fingers.current.size > 1) return
    const h = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')?.dataset.h
    if (h && sel.length) {
      const g = begin(sel, p)
      if (!g.from.size) return
      const all = around([...g.from.values()])
      const mid: [number, number] = [all.x + all.w / 2, all.y + all.h / 2]
      gesture.current = h === 'turn' ? { ...g, kind: 'turn', mid, a0: Math.atan2(p[1] - mid[1], p[0] - mid[0]) } : { ...g, kind: 'size', h: h as Handle }
      return
    }
    const hit = hitAt(kit, hits, p[0], p[1], t, seconds, reach / k)
    if (!hit) {
      if (!e.shiftKey) onSel([])
      if (e.pointerType === 'mouse') gesture.current = { ...begin([], p), kind: 'net' }
      return
    }
    const group = groupOf(kit, hit)
    const again = sel.includes(hit)
    const next = e.shiftKey ? (again ? sel.filter((id) => !group.includes(id)) : [...sel, ...group]) : again ? sel : group
    if (next !== sel) onSel(next)
    const l = layerOf(kit, hit)
    gesture.current = { ...begin(l && isBackdrop(l) && !again ? [] : next, p), kind: 'move', hit, again: again && !e.shiftKey }
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.has(e.pointerId)) return
    const p = at(e)
    fingers.current.set(e.pointerId, p)
    const g = gesture.current
    if (!g) return
    const [dx, dy] = [p[0] - g.at[0], p[1] - g.at[1]]
    if (g.kind === 'pinch') {
      const [a, b] = [...fingers.current.values()]
      if (!b || !g.from.size) return
      const f = Math.min(6, Math.max(0.15, Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d0))
      let deg = ((Math.atan2(b[1] - a[1], b[0] - a[0]) - g.a0) * 180) / Math.PI
      if (Math.abs(deg) < 5) deg = 0
      g.moved = true
      onChange(pinchMany(g.base, cv, g.from, f, deg, (a[0] + b[0]) / 2 - g.mid[0], (a[1] + b[1]) / 2 - g.mid[1]), g.key)
      return
    }
    if (!g.moved && Math.hypot(dx, dy) * k < (e.pointerType === 'mouse' ? 3 : 7)) return
    g.moved = true
    if (g.kind === 'net') { setNet({ x: Math.min(p[0], g.at[0]), y: Math.min(p[1], g.at[1]), w: Math.abs(dx), h: Math.abs(dy), r: 0 }); return }
    if (!g.from.size) return
    if (g.kind === 'turn') {
      const deg = ((Math.atan2(p[1] - g.mid[1], p[0] - g.mid[0]) - g.a0) * 180) / Math.PI
      const one = g.from.size === 1 ? [...g.from.values()][0].r : 0
      onChange(turnMany(g.base, cv, g.from, snapAngle(one + deg) - one), g.key)
      return
    }
    if (g.kind === 'size') {
      const id = [...g.from.keys()][0]
      onChange(g.from.size > 1 ? resizeMany(g.base, cv, g.from, g.h, dx, dy) : { ...g.base, layers: g.base.layers.map((l) => (l.id === id ? resizeLayer(l, cv, g.from.get(id) as Rect, g.h, dx, dy) : l)) }, g.key)
      return
    }
    const all = around([...g.from.values()])
    const others = hits.filter((l) => { const x = layerOf(kit, l.src); return x && !g.from.has(l.src) && !isBackdrop(x) && (!seconds || (t >= l.start && t < (l.end || 1e9))) }).map((l) => around([l.box]))
    const s = e.altKey ? { dx: 0, dy: 0, guides: [] } : snap({ ...all, x: all.x + dx, y: all.y + dy }, others, cv, 7 / k)
    setGuides(s.guides)
    onChange(moveMany(g.base, cv, g.from, dx + s.dx, dy + s.dy), g.key)
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.delete(e.pointerId)) return
    const g = gesture.current
    gesture.current = null
    setGuides([])
    setNet(null)
    if (!g || e.type === 'pointercancel') return
    if (g.kind === 'net' && net) {
      const inside = kit.layers.filter((l) => !isBackdrop(l) && !l.lock && !l.hide).filter((l) => { const q = around([place(l.id)]); return q.x < net.x + net.w && q.x + q.w > net.x && q.y < net.y + net.h && q.y + q.h > net.y })
      onSel([...new Set(inside.flatMap((l) => groupOf(kit, l.id)))])
    }
    if (g.kind === 'move' && !g.moved && g.again) { if (sel.length > 1) onSel([g.hit]); else onAgain(g.hit) }
  }

  const rects = sel.filter((id) => layerOf(kit, id)).map(place)
  const all = rects.length === 1 ? rects[0] : rects.length ? around(rects) : null
  const one = sel.length === 1 ? layerOf(kit, sel[0]) : undefined
  const free = sel.some((id) => { const l = layerOf(kit, id); return l && canMove(l) })
  const box = (r: Rect) => ({ left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k, transform: r.r ? `rotate(${r.r}deg)` : undefined })
  const small = all ? Math.min(all.w, all.h) * k < 46 : false
  const sides = one && !small ? (one.kind === 'text' ? (['e', 'w'] as Handle[]) : SIDES) : one?.kind === 'text' ? (['e', 'w'] as Handle[]) : []
  const upright = all && around([all])

  return (
    <div ref={area} className="ce-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-drop={dropping || undefined}>
      <KitFonts refs={fontsIn(layers)} assets={assets} />
      <Filters layers={layers} />
      <div ref={board} className="ce-board" style={{ left: ox, top: oy, width: cv.width * k, height: cv.height * k }} role="img" aria-label={words.label}>
        <div className="ce-paper" data-clear={bg ? undefined : true}>
          <Ground kit={kit} bg={bg} />
          <div ref={stage} style={{ position: 'absolute', left: 0, top: 0, width: cv.width, height: cv.height, transformOrigin: '0 0', transform: `scale(${k})` }} aria-hidden><Drawn layers={layers} assets={assets} /></div>
          {ghosts.map((g) => { const l = layerOf(kit, g.src) as ImageLayer; return (!seconds || (t >= g.start && t < g.end)) && <span key={g.id} className="ce-ghost" data-mask={l.mask} style={box(g.box)}><i>{l.logo ? words.logo : l.asset ? words.drawing : words.photo}</i></span> })}
        </div>
        {guides.map((g, i) => <i key={i} className="ce-guide" style={g.x !== undefined ? { left: g.x * k, top: 0, bottom: 0, width: 1 } : { top: (g.y as number) * k, left: 0, right: 0, height: 1 }} />)}
        {net && <i className="ce-net" style={box(net)} />}
        {rects.length > 1 && rects.map((r, i) => <i key={i} className="ce-part" style={box(r)} />)}
        {all && !moving && (
          <div className="ce-sel" style={box(all)} data-lock={!free || undefined}>
            {free && CORNERS.map((h) => <i key={h} data-h={h} />)}
            {free && sides.map((h) => <i key={h} data-h={h} />)}
            {free && <i data-h="turn" title={words.turn}><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4.500h-4.500" /></svg></i>}
          </div>
        )}
      </div>
      {size.W > 0 && cover?.({ k, x: ox, y: oy })}
      {upright && size.W > 0 && overlay?.({ x: ox + upright.x * k, y: oy + upright.y * k, w: upright.w * k, h: upright.h * k, W: size.W, H: size.H })}
    </div>
  )
}

