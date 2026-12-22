// The mark and the name for pages that carry no .cm scope of their own (sign-in, /start, the app's
// bar). The same drawing as components/cream/bits.tsx Logo, sized by the font it is set in.
import { MARK_PAPER, MARK_PATH, MARK_TILE, MARK_VIEWBOX } from '@ad/ui/mark'

export function LogoMark() {
  return (
    <svg viewBox={MARK_VIEWBOX} aria-hidden="true">
      <rect {...MARK_TILE} fill="currentColor" />
      <path d={MARK_PATH} fill={MARK_PAPER} />
    </svg>
  )
}

export function Brand({ size = 21 }: { size?: number }) {
  return (
    <span className="q-brand" style={{ fontSize: size }}>
      <LogoMark />
      <span><b>assetra</b>digital</span>
    </span>
  )
}
