import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickSiteLang, toQuanteLang } from '@/lib/quante-lang'
import { QscanClient } from './QscanClient'
import { buildMetadata } from '@/lib/seo'
import { SITE_ORIGIN } from '@/lib/domains'

export const metadata = buildMetadata({
  title: 'Import a store: bring yours over',
  description:
    'Paste the address of your store. We take its products, photos, videos and words and build you a new one that looks far better.',
  path: '/qscan',
  ogImage: `${SITE_ORIGIN}/home/og-import.jpg`,
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function QscanPage({ searchParams }: { searchParams: Search }) {
  return <QscanClient {...await pageLocale(await searchParams)} />
}

/** The visitor's language (lib/quante-lang.ts) for the shared header. */
async function pageLocale(q: Record<string, string | string[] | undefined>) {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const navLang = pickSiteLang({ query: Array.isArray(q.lang) ? q.lang[0] : q.lang, cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  // The header, offer strip and footer speak all four languages; the tool itself cs / en (de, ru → en).
  return { navLang, locale: toQuanteLang(navLang) }
}
