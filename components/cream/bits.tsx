import type { ReactNode } from 'react'

/** The mark: a black square with our arrow, and the name set next to it. */
export function Logo() {
  return (
    <span className="cm-logo">
      <svg viewBox="0 0 56 64" aria-hidden="true">
        <rect width="56" height="64" rx="11" fill="currentColor" />
        <path d="M21.6 15.6h22.6v29.8h-8.8V30.7L19.7 49.4h-7.2v-3.7l17-21.2h-7.9z" fill="#faf6ee" />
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
