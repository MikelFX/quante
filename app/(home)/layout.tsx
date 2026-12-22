import type { Metadata, Viewport } from 'next'
import { Hanken_Grotesk, Newsreader } from 'next/font/google'
import { SITE_ORIGIN } from '@/lib/domains'
import './home.css'

// The AssetraDigital homepage and pricing (owner 2026-12-22, CLAUDE.md §13zzc): cream paper, a serif
// headline, glass objects with a magenta edge, one pink ribbon and a hand-drawn shopping bag. English
// for everybody; it shares nothing with the look of app/(site) but the fonts' loader.
const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--cm-serif', display: 'swap' })
const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--cm-sans', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'AssetraDigital', template: '%s · AssetraDigital' },
  applicationName: 'AssetraDigital',
}
export const viewport: Viewport = { themeColor: '#faf6ee', colorScheme: 'light' }

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return <div className={`cm ${serif.variable} ${sans.variable}`} lang="en">{children}</div>
}
