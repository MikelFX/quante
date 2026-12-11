import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { QscanClient } from './QscanClient'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qscan — rebuild your store from its address',
  description:
    'Paste your e-shop’s address. Qscan takes its products, photos, videos and copy and builds a new, better-looking store in Quante.',
  path: '/qscan',
})

export default async function QscanPage() {
  return <QscanClient locale={await pageLocale()} />
}

/** The visitor's Quante language (lib/quante-lang.ts) for the shared Quante header. */
async function pageLocale() {
  const [jar, head] = await Promise.all([cookies(), headers()])
  return pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
}
