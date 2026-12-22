import type { Metadata } from 'next'
import { SITE_ORIGIN } from '@/lib/domains'

/** Title, description, canonical address and share card of the two English pages. */
export function homeMetadata({ path, title, full, description }: { path: '/' | '/pricing'; title?: string; full?: string; description: string }): Metadata {
  const share = full ?? `${title} · AssetraDigital`
  const url = SITE_ORIGIN + (path === '/' ? '' : path)
  return {
    title: { absolute: share },
    description,
    alternates: { canonical: url },
    openGraph: { title: share, description, url, siteName: 'AssetraDigital', locale: 'en_US', type: 'website', images: [{ url: '/home/og.jpg', width: 1200, height: 630, alt: 'We build it for you. Or give you the tools.' }] },
    twitter: { card: 'summary_large_image', title: share, description, images: ['/home/og.jpg'] },
  }
}
