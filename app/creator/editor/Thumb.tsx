'use client'

// Content Creator editor — a small live picture of any layers: the tile of an element, a module or
// one's own thing. Worked out only once it is close to the screen, because a shelf holds dozens.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ALWAYS, DEFAULT_KIT, colorOf, lum, type DesignKit, type Layer } from '@/lib/creator/kit'
import { around, type Look } from '@/lib/creator/kit-edit'
import { layoutKit, type KitLayer, type Rect } from '@/lib/creator/kit-layout'
import { Drawn, Filters, KitFonts, SAMPLE_SHOT, fontsIn, type PreviewAssets } from '../KitPreview'
import { canvasOf } from '../samples'
import { planTexts } from '@/lib/creator/kit-text'

const PHOTO = { id: 'sample', slot: 'photo' as const, name: '', w: 900, h: 1125, url: '/creator/shot-0.webp' }
/** Where a logo will be: a plain sign, readable on light and on dark. */
const MARK = { id: 'mark', slot: 'logo' as const, name: '', w: 360, h: 150, url: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150"><g fill="#a39b8c"><circle cx="75" cy="75" r="60"/><rect x="160" y="34" width="190" height="34" rx="17"/><rect x="160" y="86" width="130" height="26" rx="13"/></g></svg>')}` }
const WORDS = [['headline', 'Aa Bb'], ['sub', 'Aa Bb Cc'], ['badge', 'Aa'], ['cta', 'Aa Bb']].map(([role, text]) => ({ role, text, start: 0, end: 1 }))

/** What a layer really covers: words are often much smaller than the box they stand in. */
function inkOf(l: KitLayer): Rect {
  if (!l.nodes.some((n) => n.t === 'text' && !n.turn)) return { x: l.x, y: l.y, w: l.w, h: l.h, r: l.r }
  const b = l.nodes.map((n) => [n.x, n.y, n.x + n.w, n.y + (n.t === 'text' ? n.size * n.lh : n.h)])
  const [x0, y0, x1, y1] = [Math.min(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])), Math.max(...b.map((q) => q[3]))]
  // It turns around the middle of the layer, not around its own.
  const a = (l.r * Math.PI) / 180
  const [dx, dy] = [(x0 + x1) / 2 - l.w / 2, (y0 + y1) / 2 - l.h / 2]
  const [cx, cy] = [l.x + l.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), l.y + l.h / 2 + dx * Math.sin(a) + dy * Math.cos(a)]
  return { x: cx - (x1 - x0) / 2, y: cy - (y1 - y0) / 2, w: x1 - x0, h: y1 - y0, r: l.r }
}

export function useNear<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: '240px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  return [ref, near] as const
}

export function Thumb({ look, assets, full = false }: { look: Look; assets: PreviewAssets; full?: boolean }) {
  const [box, near] = useNear<HTMLSpanElement>()
  const [[w, h], setSize] = useState([0, 0])
  useEffect(() => { if (near && box.current) setSize([box.current.clientWidth, box.current.clientHeight]) }, [near, box])
  const cv = canvasOf('post')
  const files = useMemo(() => ({ ...assets, sample: PHOTO, mark: MARK }), [assets])
  const drawn = useMemo(() => {
    if (!near) return null
    const layers = look.layers.map((l): Layer => ({ ...(l.kind === 'image' && !l.asset ? { ...l, asset: l.logo ? 'mark' : 'sample', logo: false } : l), time: ALWAYS, on: 'both' }) as Layer)
    const kit: DesignKit = { ...DEFAULT_KIT, colors: look.colors, fonts: look.fonts, layers }
    const list = layoutKit(kit, files, cv, { texts: planTexts(WORDS, { seconds: 0, slides: 1, end: 0 }), seconds: 0 })
    if (full || !list.length) return { list, q: { x: 0, y: 0, w: cv.width, h: cv.height } }
    return { list, q: around(list.map(inkOf)) }
  }, [near, look, files, cv, full])
  // Light things with nothing of their own behind them are shown on a dark tile.
  const pale = useMemo(() => {
    const inks = look.layers.flatMap((l) => (l.kind === 'art' ? l.paths.map((p) => p.fill?.a ?? p.line.c) : l.kind === 'text' ? [(l.plate.kind === 'none' || l.plate.kind === 'underline') && !['hard', 'block'].includes(l.shadow.kind) && (l.hollow || l.outline.w < 10) ? l.fill.a : null] : l.kind === 'shape' ? [l.fill.a] : [])).filter((c): c is string => !!c)
    const light = inks.map((c) => lum(colorOf(look, c)))
    return light.some((v) => v > 0.55) && !light.some((v) => v < 0.05)
  }, [look])
  // A frame or a veil means nothing without a photo under it.
  const over = full && look.layers.every((l) => l.kind === 'frame' || l.kind === 'shape')
  const fill = full ? 1 : 0.84
  const k = drawn && w ? Math.min((w * fill) / drawn.q.w, (h * fill) / drawn.q.h) : 0
  return (
    <span ref={box} className="ce-thumb" data-full={full || undefined} data-dark={(!full && pale) || undefined} aria-hidden>
      {over && near && <img src={SAMPLE_SHOT} alt="" draggable={false} />}
      {drawn && k > 0 && <>
        <KitFonts refs={fontsIn(drawn.list)} assets={files} />
        <Filters layers={drawn.list} />
        <span style={{ position: 'absolute', left: '50%', top: '50%', width: drawn.q.w * k, height: drawn.q.h * k, transform: 'translate(-50%,-50%)' }}>
          <span style={{ position: 'absolute', left: 0, top: 0, width: cv.width, height: cv.height, transformOrigin: '0 0', transform: `scale(${k}) translate(${-drawn.q.x}px, ${-drawn.q.y}px)` }}><Drawn layers={drawn.list} assets={files} /></span>
        </span>
      </>}
    </span>
  )
}
