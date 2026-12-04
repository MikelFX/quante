import { Big_Shoulders, Bricolage_Grotesque, Cormorant_Garamond, Fraunces, Instrument_Serif, Unbounded } from 'next/font/google'

// One face per product name under the homepage hero (owner, 2026-12-04). Each is a single weight,
// latin only (the names are plain ASCII) and not preloaded, so the hero's own fonts and LCP are
// untouched; the strip sits below the hero headline and swaps in when the files arrive.
// QuanteCode uses the site's JetBrains Mono (already on the page).
export const fraunces = Fraunces({ subsets: ['latin'], display: 'swap', preload: false, weight: '600', style: 'italic', variable: '--nw-fraunces' })
export const instrument = Instrument_Serif({ subsets: ['latin'], display: 'swap', preload: false, weight: '400', style: 'italic', variable: '--nw-instrument' })
export const bricolage = Bricolage_Grotesque({ subsets: ['latin'], display: 'swap', preload: false, weight: '800', variable: '--nw-bricolage' })
export const shoulders = Big_Shoulders({ adjustFontFallback: false, subsets: ['latin'], display: 'swap', preload: false, weight: '800', variable: '--nw-shoulders' })
export const cormorant = Cormorant_Garamond({ subsets: ['latin'], display: 'swap', preload: false, weight: '700', variable: '--nw-cormorant' })
export const unbounded = Unbounded({ subsets: ['latin'], display: 'swap', preload: false, weight: '700', variable: '--nw-unbounded' })

export const productNameFontVars = [fraunces, instrument, bricolage, shoulders, cormorant, unbounded].map((f) => f.variable).join(' ')
