import type { Metadata, Viewport } from 'next'
import { jsonLdString, toolsJsonLd } from '@/lib/agents/jsonld'
import { SITE_ORIGIN } from '@/lib/domains'
import '@ad/ui/styles/cream.css'
import './home.css'
import './tools.css'

// The AssetraDigital homepage, pricing and tool pages (owner 2026-12-22, CLAUDE.md §13zzc, §13zzg): cream paper, a serif
// headline, glass objects with a magenta edge, one pink ribbon and a hand-drawn shopping bag. Since
// 2026-12-23 the homepage and the tool pages speak Czech by default and EN / DE / RU via ?lang= (pages in
// l/[lang], words in content/home-i18n); /pricing stays English for now. The base (tokens, bar, pill, footer) is packages/ui/styles/cream.css, shared with every other page.

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'AssetraDigital', template: '%s · AssetraDigital' },
  applicationName: 'AssetraDigital',
}
export const viewport: Viewport = { themeColor: '#faf6ee', colorScheme: 'light' }

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="cm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(toolsJsonLd()) }} />
      {children}
    </div>
  )
}
