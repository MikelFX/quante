import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AnnouncementBanner } from '@/components/AnnouncementBanner'
import { MotionScript } from '@ad/ui/MotionScript'
import { fontVars } from '@ad/ui/fonts'
import { ACCOUNT_SCRIPT } from '@/lib/account-hint'
import { LANG_SCRIPT } from '@/lib/lang-script'
import { MarketingConsent } from '@/components/consent/MarketingConsent'
import { LangCarry } from '@/components/LangCarry'
import './globals.css'
import '@ad/ui/styles/app-tokens.css'

export const metadata: Metadata = {
  title: { default: 'AssetraDigital', template: '%s · AssetraDigital' },
  description: 'Websites, stores, ads and audits. Built by AI, owned by you.',
  applicationName: 'AssetraDigital',
  // Icons are files: app/favicon.ico (16/32/48), icon.svg, icon1.png (96), icon2.png (192),
  // apple-icon.png (180) and app/manifest.ts — all from scripts/brand-icons.py. Google picks the
  // search-result icon from these (a multiple of 48 px, square).
}

export const viewport: Viewport = { themeColor: '#faf6ee' }

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // One look for everything we own: cream paper (owner 2026-12-22, CLAUDE.md §13zzg). data-theme is
  // constant (the older stylesheets key their light rules on it); data-motion is the visitor's
  // animation switch, applied by MotionScript before the first paint. Clerk is not here: only the
  // app's layouts load it (components/auth/QuanteClerk.tsx).
  return (
    <html
      lang="en"
      data-theme="light"
      data-motion="on"
      suppressHydrationWarning
      className={`${fontVars} h-full`}
    >
      <head>
        <MotionScript />
        {/* lang of this page: lib/lang-script.ts. The HTML says en: since 2026-12-22 the homepage, pricing and the tool pages are English for everybody (app/(home)); the script corrects it to cs/de/ru before paint on the pages that follow the visitor's language, and proxy.ts sends Content-Language. */}
        <script dangerouslySetInnerHTML={{ __html: LANG_SCRIPT }} />
        {/* signed in or not, before the first paint: the bar never swaps „Start for free“ for the account */}
        <script dangerouslySetInnerHTML={{ __html: ACCOUNT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <AnnouncementBanner />
        <TooltipProvider>
          {children}
        </TooltipProvider>
        <Analytics />
        <SpeedInsights />
        {/* ChatGPT Ads pixel, quantecode.com only, after marketing consent (lib/marketing-pixel.ts) */}
        <MarketingConsent />
        <LangCarry />
      </body>
    </html>
  )
}
