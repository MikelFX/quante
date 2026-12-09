import type { ReactNode } from 'react'
import { LiquidStage } from '../../../app/qads/liquid/LiquidStage'

// A heading of liquid metal. The text stays a real heading (search engines, screen readers,
// selection, no WebGL2 = the same words as CSS chrome); the engine pours metal exactly where the
// browser set the letters. <em> inside = the brand accent's tint. `scene="hero"` = beads keep the
// first line company and it drips onto the next; "title" pours in as it scrolls into view.

type Tag = 'h1' | 'h2' | 'h3' | 'p' | 'div'

export function LiquidHeading({ as: Tag = 'h2', className, stageClassName, scene = 'title', formed, shear, children, id, label }: {
  as?: Tag
  className?: string
  stageClassName?: string
  scene?: 'title' | 'hero'
  /** A hero that is readable at once: the letters stand from the first paint, the metal only plays on them. */
  formed?: boolean
  /** Leans the glyphs (data-liquid-shear). */
  shear?: number
  children: ReactNode
  id?: string
  label?: string
}) {
  return (
    <LiquidStage scene={scene} formed={formed} className={'lqh' + (stageClassName ? ` ${stageClassName}` : '')}>
      <Tag id={id} className={className} aria-label={label} data-liquid="" data-liquid-shear={shear}>{children}</Tag>
    </LiquidStage>
  )
}

/** Words of a headline with the highlighted ones as <em> (the liquid tints them with the accent). */
export function LiquidChars({ text, highlight = [] }: { text: string; highlight?: string[] }) {
  const words = text.split(' ')
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          {highlight.includes(w) ? <em>{w}</em> : w}
          {i < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  )
}
