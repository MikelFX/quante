import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

// Server-safe building blocks. Class names are the design's own (.btn, .glass, .lbl …) and are
// styled by styles/assetra.css + styles/paper.css (the cream look) under the .ad scope.

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

/** Delay for a .rv / .ttl entrance animation, in seconds. */
export function delay(s?: number): CSSProperties | undefined {
  return s ? { animationDelay: s + 's' } : undefined
}

// Sign-in-protected Quante routes (proxy.ts): a signed-out visitor is redirected to Clerk, so
// prefetching them only produces a blocked cross-origin request.
const PROTECTED_APP = /^\/(dashboard|new|project|billing|settings)(\/|$|\?)/

/** In-page anchors stay plain <a>; routes go through next/link. */
export function SmartLink({ href, className, children, ...rest }: { href: string; className?: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  if (href.startsWith('#') || /^(https?:|mailto:|tel:)/.test(href)) {
    return <a href={href} className={className} {...rest}>{children}</a>
  }
  return <Link href={href} className={className} prefetch={PROTECTED_APP.test(href) ? false : undefined} {...rest}>{children}</Link>
}

export interface ButtonProps {
  children: string
  href?: string
  variant?: 'pri' | 'gl' | 'plain'
  /** Light running around the edge. */
  beam?: boolean
  /** Follows the pointer slightly (fine pointers only). */
  magnetic?: boolean
  arrow?: boolean
  type?: 'button' | 'submit'
  className?: string
  disabled?: boolean
  onClick?: () => void
}

/** Pill button; the label rolls up on hover. */
export function Button({ children, href, variant = 'gl', beam, magnetic = true, arrow, type = 'button', className, disabled, onClick }: ButtonProps) {
  const cls = cx('btn', variant !== 'plain' && variant, beam && 'beam', magnetic && 'mag', className)
  const inner = (
    <>
      {/* The copy that rolls in is drawn by CSS (`::before`, attr(data-t)) and is not page text:
          the label was read twice, „Začít zdarmaZačít zdarma“ (owner 2026-12-16). */}
      <span className="t"><span>{children}</span><span aria-hidden="true" data-t={children} /></span>
      {arrow && <i className="ar" aria-hidden="true">↗</i>}
    </>
  )
  if (href) return <SmartLink href={href} className={cls} onClick={onClick}>{inner}</SmartLink>
  return <button type={type} className={cls} disabled={disabled} onClick={onClick}>{inner}</button>
}

/** Glass card with the pointer spotlight; span = columns of the 12-column bento grid. */
export function Card({ children, span, className, reveal, delaySec, as: Tag = 'article' }: { children: ReactNode; span?: 5 | 7 | 12; className?: string; reveal?: boolean; delaySec?: number; as?: 'article' | 'div' }) {
  return (
    <Tag className={cx('card glass spot', span === 5 && 'w5', span === 7 && 'w7', reveal && 'rv', className)} style={delay(delaySec)}>
      {children}
    </Tag>
  )
}

/** The outlined label over a heading. */
export function SectionLabel({ children, reveal = true }: { children: ReactNode; reveal?: boolean }) {
  return <span className={cx('lbl', reveal && 'rv')}>{children}</span>
}

/** A section's heading; words in <em> are set in italics. */
/** A headline's „e-shop“ stays on one line (browsers break after the hyphen). */
export function keepTogether(text: ReactNode): ReactNode {
  if (typeof text !== 'string') return text
  return text.split(/(\be-[^\s]+)/i).map((part, i) => (i % 2 ? <span key={i} className="nb">{part}</span> : part))
}

export function SectionTitle({ children, as: Tag = 'h2', className = 'h2' }: { children: ReactNode; as?: 'h1' | 'h2' | 'h3'; className?: string }) {
  return <Tag className={cx(className, 'ttl')}>{keepTogether(children)}</Tag>
}

export function Sub({ children, delaySec = 0.1 }: { children: ReactNode; delaySec?: number }) {
  return <p className="sub rv" style={delay(delaySec)}>{children}</p>
}

/** Visible placeholder for data we do not have yet — never invent it. */
export function Todo({ children }: { children: ReactNode }) {
  return <span className="todo">{children}</span>
}

export function Pill({ badge, children }: { badge: string; children: ReactNode }) {
  return <span className="pill glass"><b>{badge}</b>{children}</span>
}

export function CheckList({ items, className, delaySec }: { items: string[]; className?: string; delaySec?: number }) {
  return (
    <ul className={cx('checks', className)} style={delay(delaySec)}>
      {items.map((t) => <li key={t} className="glass"><i aria-hidden="true">✓</i>{t}</li>)}
    </ul>
  )
}

/** The page's headline as plain text, readable from the first frame; `highlight` = the words set in italics. */
export function CharHeading({ text, className = 'h1', highlight = [] }: { text: string; className?: string; highlight?: string[] }) {
  return (
    <h1 className={className}>
      {text.split(' ').map((word, i) => [i > 0 && ' ', highlight.includes(word) ? <em key={i}>{word}</em> : keepTogether(word)])}
    </h1>
  )
}
