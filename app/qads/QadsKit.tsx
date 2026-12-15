'use client'

// Small building blocks shared by the /qads panels (owner 2026-12-06: „graficky je to celé UI hnus“ —
// one calm, consistent look for Ad options, the voice + edit studio, Character and Plan):
//   • Seg — a segmented control (one track, the picked option filled) instead of rows of loose pills.
//   • Sheet — the studio dialog: a portal over the page, Esc / backdrop / × close, focus kept inside,
//     page scroll locked. Styles in qads-panels.css (.qk-*, .qy-*), tokens only.

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export interface SegOption<T extends string | number> { id: T; label: ReactNode; title?: string }

export function Seg<T extends string | number>({ label, value, options, onChange, size = 'md', wide = false }: {
  label: string
  value: T
  options: ReadonlyArray<SegOption<T>>
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  /** Stretch the options over the whole width. */
  wide?: boolean
}) {
  return (
    <div className={'qk-seg' + (size === 'sm' ? ' sm' : '') + (wide ? ' wide' : '')} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} title={o.title} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A labelled block inside a panel: small label (+ optional hint on the right), then the control. */
export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="qk-field">
      <div className="qk-field-h">
        {htmlFor ? <label className="qk-label" htmlFor={htmlFor}>{label}</label> : <span className="qk-label">{label}</span>}
        {hint && <span className="qk-hint">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])'

/** The studio dialog. Rendered into <body> inside `.ad.hr` + `.qz.qzh` wrappers so the Qads styles and the „Hrana“ glass apply (qads-hrana.css). */
export function Sheet({ label, onClose, children, className }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    // First field (or the close button) gets the focus.
    const box = boxRef.current
    const first = box?.querySelector<HTMLElement>('textarea, input, [data-autofocus]') ?? box?.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab' || !boxRef.current) return
      const list = [...boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
      if (!list.length) return
      const i = list.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); list[list.length - 1].focus() }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      root.style.overflow = overflow
      before?.focus?.({ preventScroll: true })
    }
  }, [])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="ad hr qy-root"><div className="ad-q hq qz qzh qy-layer">
      <div className="qy-veil" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
        <div ref={boxRef} className={'qy-sheet glass' + (className ? ' ' + className : '')} role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <span id={titleId} className="vh">{label}</span>
          <button type="button" className="qy-x" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button>
          {children}
        </div>
      </div>
    </div></div>,
    document.body,
  )
}
