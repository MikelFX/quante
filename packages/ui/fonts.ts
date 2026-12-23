import { Hanken_Grotesk, JetBrains_Mono, Newsreader, Onest, Source_Serif_4 } from 'next/font/google'

// One pair of faces for everything we own (owner 2026-12-22, CLAUDE.md §13zzg): Newsreader for headlines
// and names, Hanken Grotesk for the rest. next/font serves every subset but preloads only the listed
// ones: just latin (the English pages, ~half the bytes of latin + latin-ext). Czech letters come from
// latin-ext by unicode-range when a page has them. Preloading both delayed the first paint of the
// headline on a phone (Lighthouse mobile 2026-12-22: ~500 KB of fonts before the LCP text).
const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--cm-serif', display: 'swap' })
const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--cm-sans', display: 'swap' })
// Newsreader and Hanken have no usable Cyrillic: Russian pages set those letters in these two.
const serifCy = Source_Serif_4({ subsets: ['cyrillic'], style: ['normal', 'italic'], variable: '--cm-serif-cy', display: 'swap', preload: false })
const sansCy = Onest({ subsets: ['cyrillic'], variable: '--cm-sans-cy', display: 'swap', preload: false })
// Code only.
const mono = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--font-jetbrains-mono', display: 'swap', preload: false })

/** Class names that define the font variables, on <html> (app/layout.tsx). */
export const fontVars = [serif, sans, serifCy, sansCy, mono].map((f) => f.variable).join(' ')
