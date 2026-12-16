import type { Metadata } from 'next'
import '@ad/ui/styles/assetra.css'
import './site.css'
import './module-visuals.css'
import './cursor-edit.css'
import '@ad/ui/styles/hrana.css'
import './qscan-offer.css'
import { SITE_ORIGIN } from '@/lib/domains'
import { QscanOffer } from './_components/qscan-offer/QscanOffer'
import { OffscreenPause } from './_components/OffscreenPause'
import { HranaLight } from './_components/HranaLight'
import { SectionSizes } from './_components/SectionSizes'
import { ShineThrottle } from './_components/ShineThrottle'
import { AiReferral } from './_components/AiReferral'
import { siteOgImage } from './_components/seo'

// The website has its own host (lib/domains.ts): canonical and share URLs resolve against it.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'Assetra Digital', template: '%s · Assetra Digital' },
  applicationName: 'Assetra Digital',
  openGraph: { locale: 'cs_CZ', siteName: 'Assetra Digital', images: [siteOgImage] },
  twitter: { card: 'summary_large_image', images: [siteOgImage.url] },
}

/** The AssetraDigital website surface: Czech, the look „Hrana“ in glass (packages/ui/styles/hrana.css: panes of polished glass with the logo's 45° cut over a studio of light, the accent only where a visitor should click or look; no mercury, particles or grain; owner 2026-12-10, CLAUDE.md §13zl), one floating piece per site (owner 2026-12-16): the Qgent assistant's button on the website pages ((web)/layout.tsx), the Qscan address bar on the Quante pages (QscanOffer, renders nothing elsewhere). */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ad hr" id="top" lang="cs">
      {children}
      <QscanOffer />
      <HranaLight />
      <SectionSizes />
      <OffscreenPause />
      <ShineThrottle />
      <AiReferral />
    </div>
  )
}
