import { AD_MARK_PATH, AD_MARK_PIXEL, AD_MARK_VIEWBOX } from '../mark'
import { HRANA_MARK_PATH, HRANA_MARK_VIEWBOX, HRANA_PATH, HRANA_SQUARE, HRANA_SQUARES, HRANA_VIEWBOX } from '../hrana'
import { LiquidChars, LiquidHeading } from '../liquid/LiquidHeading'
import Link from 'next/link'
import { Fragment } from 'react'
import type { CSSProperties, ReactNode } from 'react'

// Server-safe building blocks. Class names are the design's own (.btn, .glass, .lbl …) and are
// styled by styles/assetra.css under the .ad scope.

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

/** The AD mark: an A built from a 7 × 7 pixel grid; the accent pixel in the middle of the crossbar blinks. */
export function AdMark({ className = 'mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox={AD_MARK_VIEWBOX} aria-hidden="true">
      <path d={AD_MARK_PATH} fill="currentColor" />
      <rect className="px" x={AD_MARK_PIXEL.x} y={AD_MARK_PIXEL.y} width={AD_MARK_PIXEL.size} height={AD_MARK_PIXEL.size} />
    </svg>
  )
}

/** The mark of the logo „Hrana“: the cut A with its square pixel. */
export function HranaMark({ className = 'mark hmk' }: { className?: string }) {
  return (
    <svg className={className} viewBox={HRANA_MARK_VIEWBOX} aria-hidden="true">
      <path d={HRANA_MARK_PATH} fill="currentColor" />
      <rect className="px" x={HRANA_SQUARES[0][0]} y={HRANA_SQUARES[0][1]} width={HRANA_SQUARE} height={HRANA_SQUARE} />
    </svg>
  )
}

/** The whole logo „Hrana“: ASSETRADIGITAL in its own capitals, the first A's pixel in the accent. */
export function HranaLockup({ className = 'hlk', glass = false }: { className?: string; glass?: boolean }) {
  const squares = (fill: string | undefined, pixel: boolean) =>
    HRANA_SQUARES.map(([x, y], i) => i === 0
      ? (pixel ? <rect key={i} className="px" x={x} y={y} width={HRANA_SQUARE} height={HRANA_SQUARE} /> : null)
      : <rect key={i} x={x} y={y} width={HRANA_SQUARE} height={HRANA_SQUARE} fill={fill} />)
  if (!glass) {
    return (
      <svg className={className} viewBox={HRANA_VIEWBOX} aria-hidden="true">
        <path d={HRANA_PATH} fill="currentColor" />
        {squares('currentColor', true)}
      </svg>
    )
  }
  // cast glass (the footer's giant wordmark): a see-through body, a lit rim, and one strip of light across the whole
  // word with its echo — the same reflection the glass panes carry. Colours come from CSS (`.gw-*`).
  return (
    <svg className={className} viewBox={HRANA_VIEWBOX} aria-hidden="true">
      <defs>
        <linearGradient id="hlk-gw-body" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
          <stop className="gw-t" offset="0" /><stop className="gw-m" offset=".56" /><stop className="gw-b" offset="1" />
        </linearGradient>
        <linearGradient id="hlk-gw-strip" gradientUnits="userSpaceOnUse" x1="80" y1="100" x2="380" y2="-200">
          <stop className="gw-0" offset="0" /><stop className="gw-hi" offset=".8" /><stop className="gw-edge" offset=".8" />
          <stop className="gw-edge" offset=".804" /><stop className="gw-0" offset=".804" /><stop className="gw-0" offset=".826" />
          <stop className="gw-2" offset=".826" /><stop className="gw-2" offset=".85" /><stop className="gw-0" offset=".85" />
        </linearGradient>
      </defs>
      <g className="gw-body" fill="url(#hlk-gw-body)"><path d={HRANA_PATH} />{squares(undefined, false)}</g>
      <g className="gw-strip" fill="url(#hlk-gw-strip)"><path d={HRANA_PATH} />{squares(undefined, false)}</g>
      {squares(undefined, true)?.[0]}
    </svg>
  )
}

export function Logo({ href = '/', label = 'Assetra Digital, úvod' }: { href?: string; label?: string }) {
  return (
    <SmartLink className="logo" href={href} aria-label={label}>
      <HranaLockup />
    </SmartLink>
  )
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

/** 01 SLUŽBY — the mint-ruled section label. */
export function SectionLabel({ num, children, reveal = true }: { num: string; children: ReactNode; reveal?: boolean }) {
  return <span className={cx('lbl', reveal && 'rv')}><b>{num}</b>{children}</span>
}

/** Giant uppercase headline revealed with a clip-path when its section scrolls in. */
export function SectionTitle({ children, as: Tag = 'h2', className = 'h2', liquid = false }: { children: ReactNode; as?: 'h1' | 'h2' | 'h3'; className?: string; liquid?: boolean }) {
  // liquid metal (packages/ui/liquid) on the surfaces that carry the liquid look (`.lq`)
  if (liquid) return <LiquidHeading as={Tag} className={cx(className, 'ttl')}>{children}</LiquidHeading>
  return <Tag className={cx(className, 'ttl')}>{children}</Tag>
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

/** Hero headline: letters fall in one by one, width collapsing from 125 % to 66 %. */
export function CharHeading({ text, className = 'h1', start = 0.12, step = 0.022, highlight = [], liquid = false }: { text: string; className?: string; start?: number; step?: number; highlight?: string[]; liquid?: boolean }) {
  // liquid: metal instead of the letters flying in one by one; highlighted words are tinted with
  // the accent. The headline stands from the first paint (`formed`, owner 2026-12-09: after 3.5 s
  // only „CEL E SH“ could be read) and the liquid plays on the finished letters. The stage is the
  // light's focus in the studio behind the page.
  if (liquid) {
    return (
      <div data-liquid-focus="">
        <LiquidHeading as="h1" className={className} scene="hero" formed><LiquidChars text={text} highlight={highlight} /></LiquidHeading>
      </div>
    )
  }
  let n = 0
  return (
    <h1 className={className} aria-label={text}>
      {/* A real space between the words (`.ws`, no width of its own: the gap is the word's margin) so
          the page text reads „Celý e-shop na jednom místě“, not „Celýe-shopnajednommístě“ (owner
          2026-12-16); screen readers get the aria-label. */}
      {text.split(' ').map((word, wi, words) => (
        <Fragment key={wi}>
          <span className="wd" aria-hidden="true">
            {word.split('').map((ch, ci) => (
              <span key={ci} className={highlight.includes(word) ? 'c hl' : 'c'} style={{ animationDelay: (start + n++ * step).toFixed(3) + 's' }}>{ch}</span>
            ))}
          </span>
          {wi < words.length - 1 && <span className="ws" aria-hidden="true">{' '}</span>}
        </Fragment>
      ))}
    </h1>
  )
}
