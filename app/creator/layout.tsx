import type { Metadata, Viewport } from 'next'
import { Hanken_Grotesk, Newsreader } from 'next/font/google'
import '../(home)/home.css'
import './creator.css'

// Content Creator (2026-12-22): the cream AssetraDigital look of app/(home) (§13zzc) — paper, a serif
// headline, one orange for what to press — with its own pieces under .cm.cr (creator.css). Sign-in
// is read on the server (auth()); the page renders no Clerk components, so no ClerkProvider here.
const serif = Newsreader({ subsets: ['latin', 'latin-ext'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--cm-serif', display: 'swap' })
const sans = Hanken_Grotesk({ subsets: ['latin', 'latin-ext'], variable: '--cm-sans', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'Content Creator', template: '%s · Content Creator' },
  description: 'Turn a video or photo into a finished social post: video or photo, cover, caption and the prompt behind it.',
  robots: { index: false },
}
export const viewport: Viewport = { themeColor: '#faf6ee', colorScheme: 'light' }

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  return <div className={`cm cr ${serif.variable} ${sans.variable}`}>{children}</div>
}
