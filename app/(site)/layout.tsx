import type { Metadata } from 'next'
import '@ad/ui/styles/assetra.css'
import './site.css'
import '@ad/ui/styles/paper.css'
import { SITE_ORIGIN } from '@/lib/domains'
import { OffscreenPause } from './_components/OffscreenPause'
import { SectionSizes } from './_components/SectionSizes'
import { AiReferral } from './_components/AiReferral'
import { siteOgImage } from './_components/seo'

// The website has its own host (lib/domains.ts): canonical and share URLs resolve against it.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'AssetraDigital', template: '%s · AssetraDigital' },
  applicationName: 'AssetraDigital',
  openGraph: { locale: 'cs_CZ', siteName: 'AssetraDigital', images: [siteOgImage] },
  twitter: { card: 'summary_large_image', images: [siteOgImage.url] },
}

/** The website pages in the visitor's language: cream paper (packages/ui/styles/paper.css, owner
 *  2026-12-22, CLAUDE.md §13zze). One floating piece: the assistant's button ((web)/…/layout.tsx). */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ad hr" id="top">
      {children}
      <SectionSizes />
      <OffscreenPause />
      <AiReferral />
    </div>
  )
}
