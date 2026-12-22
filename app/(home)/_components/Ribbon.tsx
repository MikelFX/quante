import type { ReactNode } from 'react'
import { ribbonPaths, type RibbonPoint } from './ribbon'

/** Where the ribbon fades into the page: a line from `a` (gone) to `b` (there), in the drawing's units. */
type Fade = { a: readonly [number, number]; b: readonly [number, number]; ends?: 'both' }

/**
 * One piece of the pink ribbon inside an <svg>. `id` must be unique on the page, `ink` names the
 * <RibbonInk> of the same drawing. The mask's stroke is what draws it (home.css `.cm-draw`): by the
 * clock where `dur` is given (the hero, on arrival), along with the scroll everywhere else; without
 * animations the whole ribbon is simply there.
 */
export function Ribbon({ id, ink, points, fade, delay, dur }: { id: string; ink: string; points: readonly RibbonPoint[]; fade?: Fade; delay?: number; dur?: number }) {
  const { band, shade, mid, max } = ribbonPaths(points)
  return (
    <g>
      <defs>
        {fade && (
          <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={fade.a[0]} y1={fade.a[1]} x2={fade.b[0]} y2={fade.b[1]}>
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset={fade.ends ? '.3' : '1'} stopColor="#fff" />
            {fade.ends && <stop offset=".72" stopColor="#fff" />}
            {fade.ends && <stop offset="1" stopColor="#fff" stopOpacity="0" />}
          </linearGradient>
        )}
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="-200" y="-200" width="2600" height="2600">
          <path className="cm-draw" style={dur ? { animationDelay: `${delay ?? 0}s`, animationDuration: `${dur}s` } : undefined} d={mid} pathLength={1} fill="none" stroke={fade ? `url(#${id}f)` : '#fff'} strokeWidth={max * 2.6} />
        </mask>
      </defs>
      <g mask={`url(#${id}m)`}>
        <path d={band} fill={`url(#${ink}b)`} />
        <path d={shade} fill={`url(#${ink}s)`} />
      </g>
    </g>
  )
}

/** The ribbon's colours, once per <svg> that draws one, under its own `id` (a gradient inside a hidden
 *  <svg> paints nothing, so the phone drawing cannot borrow the computer's). */
export function RibbonInk({ id, x = 0, y = 0, w = 2000, h = 1200 }: { id: string; x?: number; y?: number; w?: number; h?: number }) {
  return (
    <defs>
      <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={x + w} y2={y + h}>
        <stop offset="0" stopColor="#f2609f" /><stop offset=".07" stopColor="#e63a83" /><stop offset=".16" stopColor="#f27cae" /><stop offset=".3" stopColor="#df3585" /><stop offset=".45" stopColor="#f58fba" /><stop offset=".56" stopColor="#d9338c" /><stop offset=".68" stopColor="#ef6aa6" /><stop offset=".8" stopColor="#e2307f" /><stop offset=".9" stopColor="#f79abf" /><stop offset="1" stopColor="#e23f8a" />
      </linearGradient>
      <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={x + w} y2={y + h}>
        <stop offset="0" stopColor="#d02a75" /><stop offset=".2" stopColor="#c12a80" /><stop offset=".45" stopColor="#de4e93" /><stop offset=".62" stopColor="#a82490" /><stop offset=".8" stopColor="#c92477" /><stop offset="1" stopColor="#d94f97" />
      </linearGradient>
    </defs>
  )
}

/** The ribbon behind a whole section (`Section back`), drawn on a 2000 × 1240 sheet that always covers
 *  it. `hold` = the side that keeps its place when the section has another shape. */
export function RibbonSheet({ id, points, hold = 'xMidYMid', children }: { id: string; points: readonly RibbonPoint[]; hold?: 'xMidYMid' | 'xMidYMax' | 'xMinYMin'; children?: ReactNode }) {
  return (
    <svg className="cm-rib wide" viewBox="0 0 2000 1240" preserveAspectRatio={`${hold} slice`} aria-hidden="true">
      <RibbonInk id={`${id}i`} />
      {children}
      <Ribbon id={id} ink={`${id}i`} points={points} />
    </svg>
  )
}

const TAIL: readonly RibbonPoint[] = [[250, 104, 9], [286, 128, 20], [330, 190, 24], [420, 236, 12], [540, 214, 9], [650, 236, 20], [730, 210, 22], [820, 150, 14]]

/** Phones: a bag running with the ribbon behind it, across the width of the page. */
export function BagLead({ id, color, className = '' }: { id: string; color?: 'pink' | 'yellow' | 'green' | 'blue' | 'lilac'; className?: string }) {
  return (
    <svg className={`cm-lead ${className}`} viewBox="0 0 780 280" aria-hidden="true">
      <RibbonInk id={`${id}i`} w={780} h={280} />
      <Ribbon id={id} ink={`${id}i`} points={TAIL} />
      <image href={`/home/bag${color ? `-${color}` : ''}.svg`} x="0" y="4" width="282" height="269" />
    </svg>
  )
}
