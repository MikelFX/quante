// /founders: „Prvních 20 obchodů“, the founders' program (owner 2026-12-18, CLAUDE.md §13zza), what a
// founder gets, the terms, the places left and, signed in, the application with one of your live
// stores, its state, and leaving the program. App host; speaks the visitor's language (q_lang / ?lang=).
import { cookies, headers } from 'next/headers'
import { buildMetadata } from '@/lib/seo'
import { LANG_COOKIE, pickSiteLang } from '@/lib/quante-lang'
import { FoundersClient } from './FoundersClient'

export const metadata = buildMetadata({
  title: 'The first 20 stores',
  description: 'Build your store in Studio and be one of the first we show: a place on our site with a link to your store, and free hosting. Leave any time.',
  path: '/founders',
})

type Search = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function FoundersPage({ searchParams }: { searchParams: Search }) {
  const q = await searchParams
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickSiteLang({ query: one(q.lang), cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return <FoundersClient locale={locale} />
}
