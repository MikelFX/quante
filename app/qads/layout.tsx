import localFont from 'next/font/local'
import { QuanteClerk } from '@/components/auth/QuanteClerk'

// The two faces of the liquid headings (app/qads/liquid): static cuts of Archivo (OFL, licence in
// ./fonts), so the page's text and the canvas that pours metal over it use exactly the same glyphs
// in every browser — a variable font's width axis cannot be set reliably on a canvas.
const qadsWide = localFont({ src: './fonts/qads-wide.woff2', weight: '900', variable: '--font-qads-wide', display: 'swap' })
const qadsCond = localFont({ src: './fonts/qads-cond.woff2', weight: '850', variable: '--font-qads-cond', display: 'swap' })

// Qads (nav + generator) uses Clerk on the client; the root layout does not load it (components/auth/QuanteClerk.tsx).
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <QuanteClerk>
      <div className={`${qadsWide.variable} ${qadsCond.variable}`} style={{ display: 'contents' }}>{children}</div>
    </QuanteClerk>
  )
}
