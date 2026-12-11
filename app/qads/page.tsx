import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { QadsGeneratorClient } from './QadsGeneratorClient'
import { LIQUID_PROMISE_SCRIPT } from './liquid/promise'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qads — ad videos and photos from one product photo',
  description:
    'Add a product photo, get finished ad videos and photos with voice and captions. Seedance 2.5, Wan 3.0, Higgsfield, Qwen Image 3 and Claude in one place.',
  path: '/qads',
})

export default async function QadsPage() {
  return (
    <>
      {/* Before first paint: the liquid headings will pour in, so their CSS fallback must not flash. */}
      <script dangerouslySetInnerHTML={{ __html: LIQUID_PROMISE_SCRIPT }} />
      <QadsGeneratorClient locale={await pageLocale()} />
    </>
  )
}

/** The visitor's Quante language (lib/quante-lang.ts) for the shared Quante header. */
async function pageLocale() {
  const [jar, head] = await Promise.all([cookies(), headers()])
  return pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
}
