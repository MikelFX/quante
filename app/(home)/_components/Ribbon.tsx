import { ribbonPaths, type RibbonPoint } from './ribbon'

/** Where the ribbon fades into the page: a line from `a` (gone) to `b` (there), in the drawing's units. */
type Fade = { a: readonly [number, number]; b: readonly [number, number]; ends?: 'both' }

/**
 * One piece of the pink ribbon inside an <svg>. `id` must be unique on the page, `ink` names the
 * <RibbonInk> of the same drawing. The mask's stroke is
 * what draws it (home.css `.cm-draw`): on arrival in the hero, along with the scroll further down;
 * without animations the whole ribbon is simply there.
 */
export function Ribbon({ id, ink, points, fade, delay = 0, dur = 1.6 }: { id: string; ink: string; points: readonly RibbonPoint[]; fade?: Fade; delay?: number; dur?: number }) {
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
          <path className="cm-draw" style={{ animationDelay: `${delay}s`, animationDuration: `${dur}s` }} d={mid} pathLength={1} fill="none" stroke={fade ? `url(#${id}f)` : '#fff'} strokeWidth={max * 2.6} />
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
