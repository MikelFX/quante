'use client'

// Content Creator — a design drawn in the browser: the same layers as the finished piece (layoutKit)
// as elements at the format's real size, scaled down. KitPreview is the passive picture used on cards
// and next to a result; the editor's canvas draws with the same pieces (Drawn, putPose, KitFonts).
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { colorOf, kitEnd, kitRoles, libraryFont, type DesignKit, type KitAsset } from '@/lib/creator/kit'
import { fontFamily, gradeFilter, gradeOf, layerFilters, layerNodes } from '@/lib/creator/kit-dom'
import { layoutKit, type KitCanvas, type KitLayer } from '@/lib/creator/kit-layout'
import { movesOf, poseAt, poseStyle } from '@/lib/creator/kit-motion'
import { planTexts } from '@/lib/creator/kit-text'
import { stockUrl } from '@/lib/creator/stock'

export type PreviewAssets = Record<string, KitAsset & { url: string | null }>
export type Backdrop = { src: string; video?: boolean } | { color: string }
export interface SampleText { role: 'headline' | 'sub' | 'badge' | 'cta'; text: string; start: number; end: number; slide?: number }

export const urlOf = (assets: PreviewAssets) => (id: string) => (id.startsWith('s-') ? stockUrl(id) : assets[id]?.url ?? undefined)
/** Our own demo shot under a design with no picture of its own. */
export const SAMPLE_SHOT = '/samples/hlina-mlha.webp'
export function groundOf(kit: DesignKit, assets: PreviewAssets): Backdrop | null {
  const b = kit.back
  if (b.kind === 'none') return null
  if (b.kind === 'color') return { color: colorOf(kit, b.color) }
  const own = b.kind === 'photo' && b.asset ? assets[b.asset]?.url : null
  return { src: own ?? SAMPLE_SHOT }
}

/** The faces these fonts need; the browser downloads only what is really drawn. */
export function KitFonts({ refs, assets }: { refs: string[]; assets: PreviewAssets }) {
  return [...new Set(refs)].map((r) => {
    const lib = libraryFont(r)
    const url = lib ? `/creator/fonts/${lib.id}.woff2` : assets[r]?.url
    return url ? <style key={r} href={`kf-${r}`} precedence="default">{`@font-face{font-family:"${fontFamily(r)}";src:url("${url}");font-display:swap}`}</style> : null
  })
}
export const fontsIn = (layers: KitLayer[]) => [...new Set(layers.flatMap((l) => l.nodes.flatMap((n) => (n.t === 'text' ? [n.font] : []))))]

/** Drawn layers, bottom to top, not yet at any moment of time (putPose does that). */
export function Drawn({ layers, assets }: { layers: KitLayer[]; assets: PreviewAssets }) {
  const src = urlOf(assets)
  return layers.map((l) => (
    <div key={l.id} data-l={l.id} style={{ position: 'absolute', left: l.x, top: l.y, width: l.w, height: l.h }}>
      <div style={{ position: 'absolute', inset: 0, opacity: l.o }}>{layerNodes(l, src)}</div>
    </div>
  ))
}
export const Filters = ({ layers }: { layers: KitLayer[] }) => <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden><defs>{layerFilters(layers)}</defs></svg>

/** Puts drawn layers where they are at a time. `rest` = everything that is there stands in its place. */
export function putPose(root: HTMLElement, layers: KitLayer[], cv: KitCanvas, seconds: number, t: number, rest = false) {
  const els = root.querySelectorAll<HTMLElement>(':scope > [data-l]')
  layers.forEach((l, i) => {
    const s = els[i]?.style
    if (!s) return
    const there = !seconds || (t >= l.start && (!l.end || t < l.end))
    const pose = rest || !seconds ? { a: there ? 1 : 0, dx: 0, dy: 0, k: 1, r: 0, across: 1, up: 1 } : poseAt(l, movesOf(l, cv, seconds), t)
    const css = poseStyle(pose, l.h, l.r)
    s.opacity = css.opacity
    s.transform = css.transform || 'none'
    s.clipPath = css.clipPath
    s.visibility = pose.a ? 'visible' : 'hidden'
  })
}

/** Inline, so the preview also works outside the /creator pages (Admin → Designs). */
export const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', maxWidth: 'none', objectFit: 'cover' }

/** The picture under the design, graded like the finished one. */
export function Ground({ kit, bg, play, onMedia }: { kit: DesignKit; bg: Backdrop | null; play?: boolean; onMedia?: (el: HTMLVideoElement | null) => void }) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const g = gradeOf(kit.look)
  if (!bg) return null
  const style = g ? { ...FILL, filter: `url(#gr${id})` } : FILL
  return (
    <>
      {g && <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden><defs>{gradeFilter(`gr${id}`, g)}</defs></svg>}
      {'color' in bg ? <span style={{ ...style, background: bg.color }} /> : bg.video ? <video ref={onMedia} style={style} src={bg.src} muted loop playsInline autoPlay={play} /> : <img style={style} src={bg.src} alt="" loading="lazy" draggable={false} />}
    </>
  )
}

/** The moment a still preview shows: the first words are in place, the closing card has not come yet. */
const STILL = 2.4

export function KitPreview({ kit, assets, canvas, texts, seconds, bg, play = false, still = STILL, label, className }: {
  kit: DesignKit; assets: PreviewAssets; canvas: KitCanvas; texts: SampleText[]; seconds: number; bg: Backdrop; play?: boolean; still?: number; label: string; className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  // A page may hold dozens of these: each is worked out only once it is close to the screen.
  const layers = useMemo(
    () => (near ? layoutKit(kit, assets, canvas, { texts: planTexts(texts, { seconds, slides: 1, end: kitEnd(kit), roles: kitRoles(kit) }), seconds }) : []),
    [near, kit, assets, canvas, texts, seconds],
  )

  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])

  useEffect(() => {
    const el = box.current
    const inner = stage.current
    if (!el || !inner) return
    const size = () => { inner.style.transform = `scale(${el.clientWidth / canvas.width})` }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(el)
    return () => ro.disconnect()
  }, [canvas])

  useEffect(() => {
    const el = box.current
    const inner = stage.current
    if (!el || !inner) return
    putPose(inner, layers, canvas, seconds, still)
    if (!seconds || !play || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let from = 0
    let last = 0
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      if (!from) from = now
      if (now - last < 30) return
      last = now
      putPose(inner, layers, canvas, seconds, ((now - from) / 1000) % (seconds + 0.6))
    }
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (e.isIntersecting) raf = requestAnimationFrame(step)
    })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [layers, canvas, seconds, play, still])

  return (
    <div ref={box} className={`cr-kit${className ? ` ${className}` : ''}`} role="img" aria-label={label} data-tall={canvas.height > canvas.width || undefined} style={{ position: 'relative', overflow: 'hidden', aspectRatio: `${canvas.width} / ${canvas.height}` }}>
      <KitFonts refs={fontsIn(layers)} assets={assets} />
      <Filters layers={layers} />
      <Ground kit={kit} bg={bg} play={play} />
      <div ref={stage} className="cr-kit-in" style={{ position: 'absolute', left: 0, top: 0, width: canvas.width, height: canvas.height, transformOrigin: '0 0' }} aria-hidden>
        <Drawn layers={layers} assets={assets} />
      </div>
    </div>
  )
}
