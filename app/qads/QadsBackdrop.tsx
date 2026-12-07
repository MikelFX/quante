'use client'

// The studio behind /qads (owner 2026-12-07, after the frames of our 4K Qads ad): light, rays and
// glass cubes in depth, drawn by app/qads/liquid/studio.ts on one fixed canvas. Under the canvas
// lies the same studio as a plain CSS gradient (qads-liquid.css), which is what shows before the
// script runs and wherever WebGL2 is not available. Decoration only: aria-hidden, no pointer events.

import { useEffect, useRef } from 'react'
import { mountStudio } from './liquid/studio'

export function QadsBackdrop() {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const handle = mountStudio(ref.current, () => document.querySelector('.qz-word'))
    return () => handle.dispose()
  }, [])
  return (
    <div className="qz-studio" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
