'use client'

// Content Creator — a design drawn live: the same layers as the finished piece (layoutKit), as
// elements at the format's real size and scaled down. Videos play their words and logo in a loop
// (motionAt, the numbers the render uses) while the preview is on screen; with reduced motion, or
// without `play`, it is one still moment.
import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { layoutKit, libraryFont, motionAt, planTexts, type DesignKit, type KitAsset, type KitCanvas } from '@/lib/creator/kit'
import { fontFamily, layerNodes } from '@/lib/creator/kit-dom'

export type PreviewAssets = Record<string, KitAsset & { url: string | null }>
export type Backdrop = { src: string; video?: boolean } | { color: string }
export interface SampleText { role: 'headline' | 'sub' | 'badge' | 'cta'; text: string; start: number; end: number; slide?: number }

/** The faces a preview needs; the browser downloads only what is really drawn. */
export function KitFonts({ refs, assets }: { refs: string[]; assets: PreviewAssets }) {
  return [...new Set(refs)].map((r) => {
    const lib = libraryFont(r)
    const url = lib ? `/creator/fonts/${lib.id}.woff2` : assets[r]?.url
    return url ? <style key={r} href={`kf-${r}`} precedence="default">{`@font-face{font-family:"${fontFamily(r)}";src:url("${url}");font-display:swap}`}</style> : null
  })
}

/** The moment a still preview shows: the first words are in place, the end card has not come yet. */
const STILL = 2.4

/** Inline, so the preview also works outside the /creator pages (Admin → Designs). */
const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', maxWidth: 'none', objectFit: 'cover' }

export function KitPreview({ kit, assets, canvas, texts, seconds, bg, play = false, still = STILL, label, className }: {
  kit: DesignKit; assets: PreviewAssets; canvas: KitCanvas; texts: SampleText[]; seconds: number; bg: Backdrop; play?: boolean; still?: number; label: string; className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const layers = useMemo(
    () => layoutKit(kit, assets, canvas, { texts: planTexts(texts, { seconds, slides: 1, endCard: kit.end.kind !== 'none' }), seconds }),
    [kit, assets, canvas, texts, seconds],
  )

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
    const nodes = stage.current?.querySelectorAll<HTMLElement>(':scope > [data-l]')
    if (!el || !nodes) return
    const put = (t: number) => layers.forEach((l, i) => {
      const m = motionAt(l, t)
      const s = nodes[i]?.style
      if (!s) return
      s.opacity = String(m.a)
      s.transform = m.dy || m.k !== 1 ? `translateY(${m.dy}px) scale(${m.k})` : 'none'
    })
    if (!seconds) { put(0); return }
    put(still)
    if (!play || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let from = 0
    let last = 0
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      if (!from) from = now
      if (now - last < 30) return
      last = now
      put(((now - from) / 1000) % (seconds + 0.6))
    }
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (e.isIntersecting) raf = requestAnimationFrame(step)
    })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [layers, seconds, play, still])

  return (
    <div ref={box} className={`cr-kit${className ? ` ${className}` : ''}`} role="img" aria-label={label} data-tall={canvas.height > canvas.width || undefined} style={{ position: 'relative', overflow: 'hidden', aspectRatio: `${canvas.width} / ${canvas.height}` }}>
      <KitFonts refs={[kit.text.heading, kit.text.body]} assets={assets} />
      {'color' in bg ? <span style={{ ...FILL, background: bg.color }} /> : bg.video ? <video style={FILL} src={bg.src} muted loop playsInline autoPlay={play} /> : <img style={FILL} src={bg.src} alt="" loading="lazy" />}
      <div ref={stage} style={{ position: 'absolute', left: 0, top: 0, width: canvas.width, height: canvas.height, transformOrigin: '0 0' }} aria-hidden>
        {layers.map((l) => (
          <div key={l.id} data-l={l.id} style={{ position: 'absolute', left: l.x, top: l.y, width: l.w, height: l.h, opacity: 0 } as CSSProperties}>
            {layerNodes(l, (id) => assets[id]?.url ?? undefined)}
          </div>
        ))}
      </div>
    </div>
  )
}
