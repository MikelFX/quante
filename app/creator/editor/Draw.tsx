'use client'

// Content Creator editor — drawing into the design by hand. A stroke is smoothed into a few points (or
// into the circle, square, triangle or straight line the hand meant), and all strokes of one drawing are
// one ordinary element: it can be moved, resized, recoloured and animated like anything else.
import { useRef, useState, type PointerEvent } from 'react'
import { ART, ART_POINTS, colorOf, solid, trimArt, type ArtLayer, type ArtPath, type Color, type DesignKit } from '@/lib/creator/kit'
import { boxFrom, isTall, tallBox, type KitCanvas } from '@/lib/creator/kit-layout'
import { dotsPath, ellipse, extent, fitCurve, guessShape, outlineOf, parsePath, pathOf, sample, type Pt } from '@/lib/creator/outline'
import { Check, Row, Slide, Swatches, Tiles } from './controls'
import type { EditorCopy } from './copy-editor'

export const PENS = ['pen', 'brush', 'marker', 'area'] as const
export type PenKind = (typeof PENS)[number]
export interface PenSet { kind: PenKind; color: Color; size: number; tidy: boolean }
export const FIRST_PEN: PenSet = { kind: 'pen', color: '@1', size: 14, tidy: true }

/** A stroke of the hand, in px of the picture, as a path. */
export function strokePath(raw: Pt[], pen: PenSet): ArtPath | null {
  if (!raw.length) return null
  const long = raw.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0), 0)
  const line = { w: pen.kind === 'area' ? 0 : pen.kind === 'marker' ? pen.size * 2.4 : pen.size, c: pen.color }
  if (long < 4) { const [x, y] = raw[0]; const r = Math.max(3, line.w / 2 || pen.size / 2); return { d: pathOf(ellipse(x, y, r, r), true), fill: solid(pen.color), line: { w: 0, c: pen.color }, round: true } }
  const gap = Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1])
  const closed = pen.kind === 'area' || (long > 60 && gap < Math.max(18, long * 0.08))
  const shape = pen.tidy ? guessShape(raw, closed) : null
  const nodes = shape?.nodes ?? fitCurve(raw, 2.6, closed)
  const z = shape?.closed ?? closed
  if (nodes.length < 2) return null
  if (pen.kind === 'area') return { d: pathOf(nodes, true), fill: solid(pen.color), line, round: true }
  if (pen.kind === 'brush') {
    const list = outlineOf(sample(nodes, z, 9), z, { ends: 'round', half: (dir, at) => Math.max(1.5, (pen.size / 2) * (0.62 + 0.5 * Math.abs(Math.sin(dir - 0.7))) * (z ? 1 : 0.3 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.1 + at * 0.84)) ** 0.6)) })
    return { d: list.map((c) => dotsPath(c)).join(''), fill: solid(pen.color), line: { w: 0, c: pen.color }, round: true }
  }
  return { d: pathOf(nodes, z), fill: null, line, round: pen.kind === 'pen' }
}

/** All strokes of one drawing as one element where they were drawn. */
export function drawingOf(id: string, name: string, strokes: ArtPath[], cv: KitCanvas): ArtLayer {
  const l = trimArt({ ...ART, id, name, paths: strokes, vw: cv.width, vh: cv.height })
  const e = extent(strokes.flatMap((p) => parsePath(p.d, ART_POINTS).map((c) => ({ nodes: c.n, closed: c.z })))) ?? { x: 0, y: 0, w: 1, h: 1 }
  const m = Math.max(0, ...strokes.map((p) => p.line.w)) / 2
  const place = boxFrom({ x: e.x - m, y: e.y - m, w: Math.max(1, e.w + 2 * m), h: Math.max(1, e.h + 2 * m), r: 0 }, cv)
  return isTall(cv) ? { ...l, tall: place } : { ...l, tall: tallBox(place, 'art'), post: place }
}

/** Lies over the picture while the Draw tab is open. */
export function DrawOver({ kit, pen, cv, k, x, y, onStroke, label }: { kit: DesignKit; pen: PenSet; cv: KitCanvas; k: number; x: number; y: number; onStroke: (p: ArtPath) => void; label: string }) {
  const [live, setLive] = useState<Pt[]>([])
  const on = useRef<number | null>(null)
  const pts = useRef<Pt[]>([])
  const at = (e: { clientX: number; clientY: number }, el: Element): Pt => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / k, (e.clientY - b.top) / k] }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 0 || on.current !== null) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    on.current = e.pointerId
    pts.current = [at(e, e.currentTarget)]
    setLive(pts.current)
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (on.current !== e.pointerId) return
    e.stopPropagation()
    const el = e.currentTarget
    const more = (e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]).map((n) => at(n, el))
    const last = pts.current[pts.current.length - 1]
    const far = more.filter((p) => Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.5)
    if (far.length && pts.current.length < 4000) { pts.current = [...pts.current, ...far]; setLive(pts.current) }
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (on.current !== e.pointerId) return
    e.stopPropagation()
    on.current = null
    const p = e.type === 'pointercancel' ? null : strokePath(pts.current, pen)
    setLive([])
    if (p) onStroke(p)
  }
  const c = colorOf(kit, pen.color)
  const w = pen.kind === 'marker' ? pen.size * 2.4 : pen.kind === 'area' ? 4 : pen.size
  return (
    <svg className="ce-draw" style={{ left: x, top: y, width: cv.width * k, height: cv.height * k }} viewBox={`0 0 ${cv.width} ${cv.height}`} role="application" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {live.length > 1 && <path d={`M${live.map((p) => p.map((v) => Math.round(v * 10) / 10).join(' ')).join('L')}${pen.kind === 'area' ? 'Z' : ''}`} fill={pen.kind === 'area' ? c : 'none'} fillOpacity={0.6} stroke={c} strokeWidth={w} strokeLinecap={pen.kind === 'marker' ? 'butt' : 'round'} strokeLinejoin="round" />}
    </svg>
  )
}

const PEN_ICON: Record<PenKind, React.ReactNode> = {
  pen: <svg viewBox="0 0 48 24"><path d="M4 16C12 2 18 24 26 12S40 6 44 10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>,
  brush: <svg viewBox="0 0 48 24"><path d="M3 15C12 4 18 19 27 11 35 5 41 6 45 8 40 10 35 11 29 17 18 25 13 9 3 15Z" fill="currentColor" /></svg>,
  marker: <svg viewBox="0 0 48 24"><path d="M5 14C14 6 22 20 30 12l13-2" fill="none" stroke="currentColor" strokeWidth="8" /></svg>,
  area: <svg viewBox="0 0 48 24"><path d="M10 12C10 3 22 2 28 5s13 2 12 9-14 8-20 6-10-2-10-8Z" fill="currentColor" /></svg>,
}

export function DrawTab({ e, kit, pen, setPen, strokes, onBack, onDone, children }: { e: EditorCopy; kit: DesignKit; pen: PenSet; setPen: (p: PenSet) => void; strokes: number; onBack: () => void; onDone: () => void; children?: React.ReactNode }) {
  return (
    <>
      <p className="ce-note">{e.drawLead}</p>
      <Tiles label={e.tabs.draw} value={pen.kind} onChange={(kind) => setPen({ ...pen, kind })} options={PENS.map((p) => [p, PEN_ICON[p], e.pens[p]] as const)} />
      <Row label={e.color}><Swatches label={e.color} kit={kit} value={pen.color} onChange={(color) => setPen({ ...pen, color })} /></Row>
      {pen.kind !== 'area' && <Slide label={e.size} value={pen.size} min={3} max={80} onChange={(size) => setPen({ ...pen, size })} />}
      <Check label={e.tidy} value={pen.tidy} onChange={(tidy) => setPen({ ...pen, tidy })} />
      <p className="ce-note">{e.tidyNote}</p>
      <div className="ce-btns">
        <button type="button" className="cm-pill sm" disabled={!strokes} onClick={onDone}>{e.drawDone}</button>
        <button type="button" className="cr-link" disabled={!strokes} onClick={onBack}>{e.drawUndo}</button>
      </div>
      {children}
    </>
  )
}
