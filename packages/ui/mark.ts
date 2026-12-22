// The AssetraDigital mark (cream brand, owner 2026-12-22): a lowercase „a“ that is also an arrow to the
// upper right, in paper white on an ink tile. Plain data, no imports: the web pages (LogoMark), the
// favicons (scripts/brand-icons.py reads this file) and OG images draw the same shape.
export const MARK_VIEWBOX = '0 0 56 64'
export const MARK_TILE = { width: 56, height: 64, rx: 11 } as const
export const MARK_PATH = 'M21.6 15.6h22.6v29.8h-8.8V30.7L19.7 49.4h-7.2v-3.7l17-21.2h-7.9z'
/** The same outline as corners, for renderers without SVG paths. */
export const MARK_POINTS = [[21.6, 15.6], [44.2, 15.6], [44.2, 45.4], [35.4, 45.4], [35.4, 30.7], [19.7, 49.4], [12.5, 49.4], [12.5, 45.7], [29.5, 24.5], [21.6, 24.5]] as const
export const MARK_INK = '#1d1b1a'
export const MARK_PAPER = '#faf6ee'
