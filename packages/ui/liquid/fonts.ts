import localFont from 'next/font/local'

// The faces of the liquid headings: static cuts of Archivo (OFL, licence in app/qads/fonts), the
// same glyphs as the site's display type (Archivo 850 at 66 % width) — the canvas that pours the
// metal cannot set a variable font's width axis, so the page and the liquid both use these cuts.
export const liquidCond = localFont({ src: '../../../app/qads/fonts/qads-cond.woff2', weight: '850', variable: '--font-qads-cond', display: 'swap', preload: true })
export const liquidWide = localFont({ src: '../../../app/qads/fonts/qads-wide.woff2', weight: '900', variable: '--font-qads-wide', display: 'swap', preload: false })
/** Put on the surface root: the two variables the liquid headings use. */
export const liquidFontVars = `${liquidCond.variable} ${liquidWide.variable}`
