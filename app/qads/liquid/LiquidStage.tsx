'use client'

// Qads liquid look (owner 2026-12-07: „rtuť reálná místo hlavních nadpisů“). Wrap headings in a
// <LiquidStage> and mark the text with data-liquid: it stays real text for search engines, screen
// readers and browsers without WebGL2 (there it is CSS chrome), and the engine pours liquid metal
// over exactly where the browser set it. `<em>` inside is tinted with the accent;
// data-liquid-shear leans the glyphs. scene "hero": the first line is the wordmark — it pours in,
// beads keep it company and it drips onto the line below; "title": still metal, drawn before it
// scrolls into view (a hover or a tap still ripples it).

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { mountLiquid, promiseLiquid, type LiquidScene } from './engine'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function LiquidStage({ scene = 'title', className, children }: { scene?: LiquidScene; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  // Arriving by a client-side navigation the inline script never ran: promise here, before paint.
  useBeforePaint(() => { promiseLiquid() }, [])
  useEffect(() => {
    if (!ref.current || !canvas.current) return
    const handle = mountLiquid(ref.current, canvas.current, scene)
    return () => handle.dispose()
  }, [scene])
  return (
    <div ref={ref} className={'qlq' + (className ? ` ${className}` : '')} data-scene={scene}>
      {children}
      <canvas ref={canvas} className="qlq-c" aria-hidden="true" />
    </div>
  )
}
