'use client'

// The studio behind a whole surface: a wall of light with rays and glass cubes in depth (the Qads
// studio, app/qads/liquid/studio.ts), drawn on one fixed canvas. The light sits behind the element
// marked [data-liquid-focus] (else the page's first liquid heading). Under the canvas the same
// studio is a plain CSS gradient (liquid.css), which is what shows before the script runs and
// wherever WebGL2 is not available. Decoration only: aria-hidden, no pointer events.

import { useEffect, useRef } from 'react'
import { mountStudio } from '../../../app/qads/liquid/studio'

const focus = () => document.querySelector('[data-liquid-focus]') ?? document.querySelector('.lq .qlq')

export function LiquidStudio() {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const handle = mountStudio(ref.current, focus)
    return () => handle.dispose()
  }, [])
  return (
    <div className="lq-studio" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
