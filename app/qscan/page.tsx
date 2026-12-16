import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickSiteLang, toQuanteLang } from '@/lib/quante-lang'
import { QscanClient } from './QscanClient'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qscan — rebuild your store from its address',
  description:
    'Paste your e-shop’s address. Qscan takes its products, photos, videos and copy and builds a new, better-looking store in Quante.',
  path: '/qscan',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function QscanPage({ searchParams }: { searchParams: Search }) {
  return <QscanClient {...await pageLocale(await searchParams)} />
}

/** The visitor's Quante language (lib/quante-lang.ts) for the shared Quante header. */
async function pageLocale(q: Record<string, string | string[] | undefined>) {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const navLang = pickSiteLang({ query: Array.isArray(q.lang) ? q.lang[0] : q.lang, cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  // The header, offer strip and footer speak all four languages; the tool itself cs / en (de, ru → en).
  return { navLang, locale: toQuanteLang(navLang) }
}
