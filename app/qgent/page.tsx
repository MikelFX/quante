import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickSiteLang, toQuanteLang } from '@/lib/quante-lang'
import { QgentSwarmClient } from './QgentSwarmClient'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qgent — 20 agents go through your store',
  description:
    'Paste your e-shop’s address: twenty agents go through it live and suggest changes you accept or reject, or build you a new store from the old one.',
  path: '/qgent',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function QgentPage({ searchParams }: { searchParams: Search }) {
  return <QgentSwarmClient {...await pageLocale(await searchParams)} />
}

/** The visitor's Quante language (lib/quante-lang.ts) for the shared Quante header. */
async function pageLocale(q: Record<string, string | string[] | undefined>) {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const navLang = pickSiteLang({ query: Array.isArray(q.lang) ? q.lang[0] : q.lang, cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  // The header, offer strip and footer speak all four languages; the tool itself cs / en (de, ru → en).
  return { navLang, locale: toQuanteLang(navLang) }
}
