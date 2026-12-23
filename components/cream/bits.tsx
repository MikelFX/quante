import type { ReactNode } from 'react'
import { MARK_PAPER, MARK_PATH, MARK_TILE, MARK_VIEWBOX } from '@ad/ui/mark'

/** The mark: a black square with our arrow, and the name set next to it. */
export function Logo() {
  return (
    <span className="cm-logo">
      <svg viewBox={MARK_VIEWBOX} aria-hidden="true">
        <rect {...MARK_TILE} fill="currentColor" />
        <path d={MARK_PATH} fill={MARK_PAPER} />
      </svg>
      <span><b>assetra</b>digital</span>
    </span>
  )
}

export const Arrow = () => (
  <svg className="cm-arr" viewBox="0 0 28 20" aria-hidden="true">
    <path d="M2 10h23M17 2.6 25.4 10 17 17.4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** A pill button with a hard ink shadow. `kind="go"` is the orange one: one per screen. */
export function Pill({ href, kind = 'go', small, children, ...rest }: { href: string; kind?: 'go' | 'plain'; small?: boolean; children: ReactNode; [data: `data-${string}`]: string }) {
  return (
    <a className={`cm-pill ${kind}${small ? ' sm' : ''}`} href={href} {...rest}>
      <span>{children}</span>
      <Arrow />
    </a>
  )
}

/** A hand-drawn five-point star, never quite even. */
export const Star = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 86 96" aria-hidden="true">
    <path d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
)

/** A tick that breaks out of its circle. */
export const Tick = () => <svg className="cm-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 9.5A9 9 0 1 1 16 4M8 11.5l3.8 3.8L21 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
