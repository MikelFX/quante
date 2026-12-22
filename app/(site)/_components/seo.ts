import type { Metadata } from 'next'
import { OG_LOCALE, SITE_LANGS, langAlternates, langUrl, type SiteLang } from '@/lib/site-lang'

// Share + canonical metadata for the website pages. URLs are relative: the site layout sets
// metadataBase to the website's own host (lib/domains.ts). Every page passes its share image
// explicitly — a child page's openGraph replaces the parent's, it is not merged.

export const siteOgImage = { url: '/home/og.jpg', width: 1200, height: 630, alt: 'We build it for you. Or give you the tools.' }

/** A page with its own cream card in public/home (og-<card>.jpg, made like the tool cards: project files,
 *  assetra-kremovy-web/zdroje/og-dalsi.mjs). */
export const siteOgCard = (card: string, alt: string) => ({ ...siteOgImage, url: `/home/og-${card}.jpg`, alt })

/** Every website page has one address for all four languages (lib/site-lang.ts): the canonical of a
 *  language carries `?lang=`, every language is sent as hreflang (x-default = the plain address). */
export function siteShare({ path, title, description, type, lang = 'cs', image = siteOgImage }: { path: string; title: string; description: string; type?: 'website'; lang?: SiteLang; image?: typeof siteOgImage }): Metadata {
  const url = langUrl(path, lang)
  return {
    alternates: { canonical: url, languages: langAlternates(path) },
    openGraph: { ...(type ? { type } : {}), locale: OG_LOCALE[lang], alternateLocale: SITE_LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]), siteName: 'AssetraDigital', url, title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  }
}
