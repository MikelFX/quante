import type { Metadata } from 'next'
import { SITE_ORIGIN } from '@/lib/domains'
import { OG_LOCALE, SITE_LANGS, langAlternates, langUrl, type SiteLang } from '@/lib/site-lang'

// Share + canonical metadata for the website pages. URLs are relative: the site layout sets
// metadataBase to the website's own host (lib/domains.ts). Every page passes its share image
// explicitly — a child page's openGraph replaces the parent's, it is not merged.

export const siteOgImage = { url: '/og', width: 1200, height: 630, alt: 'Assetra Digital — AI řešení a software na míru' }

/** Every website page has one address for all four languages (lib/site-lang.ts): the canonical of a
 *  language carries `?lang=`, every language is sent as hreflang (x-default = the plain address). */
export function siteShare({ path, title, description, type, lang = 'cs' }: { path: string; title: string; description: string; type?: 'website'; lang?: SiteLang }): Metadata {
  const url = langUrl(path, lang)
  return {
    alternates: { canonical: url, languages: langAlternates(path) },
    openGraph: { ...(type ? { type } : {}), locale: OG_LOCALE[lang], alternateLocale: SITE_LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]), siteName: 'Assetra Digital', url, title, description, images: [siteOgImage] },
    twitter: { card: 'summary_large_image', title, description, images: [siteOgImage.url] },
  }
}

/** Quante's share card (app/(site)/og/quante), by its absolute URL: /og lives on the website host. */
export const quanteOgImage = { url: SITE_ORIGIN + '/og/quante', width: 1200, height: 630, alt: 'Quante — celý e-shop na jednom místě' }

/** /quante/qgent shares the grid of the 20 agents (app/(site)/og/qgent): Czech, and English for the
 *  other languages. */
export const qgentOgImage = {
  cs: { url: SITE_ORIGIN + '/og/qgent', width: 1200, height: 630, alt: 'Qgent: 20 agentů a jejich nálezy' },
  en: { url: SITE_ORIGIN + '/og/qgent/en', width: 1200, height: 630, alt: 'Qgent: 20 agents and their findings' },
} as const
export const qgentOgImageFor = (lang: SiteLang) => (lang === 'cs' ? qgentOgImage.cs : qgentOgImage.en)

/** Share + canonical metadata for the Quante pages (quantecode.com, (quante)/layout.tsx sets
 *  metadataBase to the app host). Every Quante page has one address for every language
 *  (lib/site-lang.ts): `path` is the plain (Czech) address, the canonical of a language carries
 *  `?lang=`, and every language is sent as hreflang (x-default = the plain address). */
export function quanteShare({ path, title, description, lang = 'cs', image: own }: {
  path: string
  title: string
  description: string
  lang?: SiteLang
  /** a page's own share image; default the Quante card */
  image?: { url: string; width: number; height: number; alt: string }
}): Metadata {
  const image = own ?? quanteOgImage
  const url = langUrl(path, lang)
  return {
    alternates: { canonical: url, languages: langAlternates(path) },
    openGraph: { locale: OG_LOCALE[lang], alternateLocale: SITE_LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]), siteName: 'Quante', url, title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  }
}
