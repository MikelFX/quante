import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickSiteLang, toQuanteLang } from '@/lib/quante-lang'
import { QadsGeneratorClient } from './QadsGeneratorClient'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Ads: videos and photos from one product photo',
  description:
    'Add a product photo, get finished ad videos and photos with voice and captions. Seedance 2.5, Wan 3.0, Higgsfield, Qwen Image 3 and Claude in one place.',
  path: '/qads',
  // The tool itself. Search shows its page on the website, assetradigital.agency/ads (two pages
  // with one title on two domains split the ranking, SEO audit 2026-12-22).
  robots: 'noindex-follow',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function QadsPage({ searchParams }: { searchParams: Search }) {
  return (
    <QadsGeneratorClient {...await pageLocale(await searchParams)} />
  )
}

/** The visitor's language (lib/quante-lang.ts) for the shared header. */
async function pageLocale(q: Record<string, string | string[] | undefined>) {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const navLang = pickSiteLang({ query: Array.isArray(q.lang) ? q.lang[0] : q.lang, cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  // The header, offer strip and footer speak all four languages; the tool itself cs / en (de, ru → en).
  return { navLang, locale: toQuanteLang(navLang) }
}
