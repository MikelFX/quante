'use client'

import { useState } from 'react'

/**
 * Before / after slider (owner 2026-12-18): the business's current website on the left, our proposal on
 * the right, a handle to move the divide. A real range input does the work (keyboard, touch, screen
 * readers); the picture only follows it with a clip-path — no layout changes while dragging.
 * Pictures: `<src>.webp` (1600 × 1000) + `<src>-800.webp`. Words come translated from the server.
 */
export function BeforeAfter({ before, after, beforeAlt, afterAlt, labels, note, className }: {
  before: string
  after: string
  beforeAlt: string
  afterAlt: string
  labels: { before: string; after: string; hint: string; range: string }
  note?: string
  className?: string
}) {
  const [pos, setPos] = useState(50)
  const img = (src: string, alt: string, cls: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={cls}
      src={`${src}.webp`}
      srcSet={`${src}-800.webp 800w, ${src}.webp 1600w`}
      sizes="(max-width: 760px) 100vw, 760px"
      width={1600}
      height={1000}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
    />
  )
  return (
    <figure className={['ba glass', className].filter(Boolean).join(' ')} style={{ ['--ba' as string]: `${pos}%` }} data-before-after>
      <div className="ba-frame">
        {img(after, afterAlt, 'ba-img ba-after')}
        {img(before, beforeAlt, 'ba-img ba-before')}
        <span className="ba-tag ba-tag-b" aria-hidden="true">{labels.before}</span>
        <span className="ba-tag ba-tag-a" aria-hidden="true">{labels.after}</span>
        <span className="ba-line" aria-hidden="true"><i /></span>
        <input
          className="ba-range"
          type="range"
          min={0}
          max={100}
          step={1}
          value={pos}
          aria-label={labels.range}
          aria-valuetext={`${labels.before} ${pos} % · ${labels.after} ${100 - pos} %`}
          onChange={(e) => setPos(Number(e.target.value))}
        />
      </div>
      <figcaption className="ba-cap">
        <span>{labels.hint}</span>
        {note && <span className="ba-note">{note}</span>}
      </figcaption>
    </figure>
  )
}
