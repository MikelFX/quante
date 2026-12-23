import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickSiteLang, toQuanteLang } from '@/lib/quante-lang'
import { QgentSwarmClient } from './QgentSwarmClient'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Audit: twenty agents in your store',
  description:
    'Give them the address of your store. Twenty agents look around it, tell you what stops people from buying and you say yes or no to each thing.',
  path: '/qgent',
  // The tool itself. Search shows its page on the website, assetradigital.agency/audit (two pages
  // with one title on two domains split the ranking, SEO audit 2026-12-22).
  robots: 'noindex-follow',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function QgentPage({ searchParams }: { searchParams: Search }) {
  return <QgentSwarmClient {...await pageLocale(await searchParams)} />
}

/** The language the visitor picked (lib/quante-lang.ts), for the bar and the footer. */
async function pageLocale(q: Record<string, string | string[] | undefined>) {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const navLang = pickSiteLang({ query: Array.isArray(q.lang) ? q.lang[0] : q.lang, cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  // The bar and the footer speak all four languages; the page is English, the ChatGPT ads check cs / en.
  return { navLang, locale: toQuanteLang(navLang) }
}
