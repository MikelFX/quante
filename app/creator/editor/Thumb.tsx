'use client'

// Content Creator editor — a small live picture of any layers: the tile of an element, a module or
// one's own thing. Worked out only once it is close to the screen, because a shelf holds dozens.
import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_KIT, colorOf, lum, type DesignKit, type Layer } from '@/lib/creator/kit'
import { around, type Look } from '@/lib/creator/kit-edit'
import { layoutKit } from '@/lib/creator/kit-layout'
import { Drawn, Filters, KitFonts, fontsIn, type PreviewAssets } from '../KitPreview'
import { canvasOf } from '../samples'
import { planTexts } from '@/lib/creator/kit-text'

const PHOTO = { id: 'sample', slot: 'photo' as const, name: '', w: 900, h: 1125, url: '/creator/shot-0.webp' }
const ALL_TIME = { a: 'start', s: 0, b: 'end', e: 0 } as const
const WORDS = [['headline', 'Aa Bb'], ['sub', 'Aa Bb Cc'], ['badge', 'Aa'], ['cta', 'Aa Bb']].map(([role, text]) => ({ role, text, start: 0, end: 1 }))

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
  const [w, setW] = useState(0)
  useEffect(() => { if (near && box.current) setW(box.current.clientWidth) }, [near, box])
  const cv = canvasOf('post')
  const files = useMemo(() => ({ ...assets, sample: PHOTO }), [assets])
  const drawn = useMemo(() => {
    if (!near) return null
    const layers = look.layers.map((l): Layer => ({ ...(l.kind === 'image' && !l.asset ? { ...l, asset: 'sample', logo: false } : l), time: ALL_TIME, on: 'both' }) as Layer)
    const kit: DesignKit = { ...DEFAULT_KIT, colors: look.colors, fonts: look.fonts, layers }
    const list = layoutKit(kit, files, cv, { texts: planTexts(WORDS, { seconds: 0, slides: 1, end: 0 }), seconds: 0 })
    if (full || !list.length) return { list, q: { x: 0, y: 0, w: cv.width, h: cv.height } }
    return { list, q: around(list.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h, r: l.r }))) }
  }, [near, look, files, cv, full])
  // Light things are shown on a dark tile.
  const pale = useMemo(() => {
    const inks = look.layers.flatMap((l) => (l.kind === 'text' ? [l.plate.kind === 'none' && l.shadow.kind === 'none' && l.outline.w < 10 ? l.fill.a : null] : l.kind === 'shape' ? [l.fill.a] : [])).filter((c): c is string => !!c)
    return inks.length > 0 && inks.every((c) => lum(colorOf(look, c)) > 0.55)
  }, [look])
  const k = drawn && w ? Math.min((w * (full ? 1 : 0.84)) / drawn.q.w, ((full ? w * 1.25 : w) * (full ? 1 : 0.84)) / drawn.q.h) : 0
  return (
    <span ref={box} className="ce-thumb" data-full={full || undefined} data-dark={(!full && pale) || undefined} aria-hidden>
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
