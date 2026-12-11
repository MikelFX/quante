'use client'
import { useId, useState, type ReactNode } from 'react'

/** The full price table: always open on a computer; on a phone folded behind one button
 *  (owner 2026-12-11: the 16 rows were a third of the phone page — the calculator answers first). */
export function PriceTableToggle({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="qpt-wrap" data-open={open ? '' : undefined}>
      <button type="button" className="qpt-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {label}<span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      <div id={id} className="qpt-body">{children}</div>
    </div>
  )
}
