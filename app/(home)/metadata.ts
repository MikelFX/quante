import type { Metadata } from 'next'
import type { ToolPath } from '@/content/tools'
import { SITE_ORIGIN } from '@/lib/domains'

/** Title, description, canonical address and share card of the English pages. `og` = the page's own
 *  card in public/home/ (scripts: project files, assetra-kremovy-web/zdroje). */
export function homeMetadata({ path, title, full, description, og = 'og', ogAlt = 'We build it for you. Or give you the tools.' }: { path: '/' | '/pricing' | ToolPath; title?: string; full?: string; description: string; og?: string; ogAlt?: string }): Metadata {
  const share = full ?? `${title} · AssetraDigital`
  const url = SITE_ORIGIN + (path === '/' ? '' : path)
  return {
    title: { absolute: share },
    description,
    alternates: { canonical: url },
    openGraph: { title: share, description, url, siteName: 'AssetraDigital', locale: 'en_US', type: 'website', images: [{ url: `/home/${og}.jpg`, width: 1200, height: 630, alt: ogAlt }] },
    twitter: { card: 'summary_large_image', title: share, description, images: [`/home/${og}.jpg`] },
  }
}
