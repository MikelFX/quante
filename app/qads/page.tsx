import { QadsGeneratorClient } from './QadsGeneratorClient'
import { LIQUID_PROMISE_SCRIPT } from './liquid/promise'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qads — ad videos and photos from one product photo',
  description:
    'Upload a product photo, pick a style and formats. Qads produces ad videos and photos you can download individually or as a ZIP — where you post them is up to you.',
  path: '/qads',
})

export default function QadsPage() {
  return (
    <>
      {/* Before first paint: the liquid headings will pour in, so their CSS fallback must not flash. */}
      <script dangerouslySetInnerHTML={{ __html: LIQUID_PROMISE_SCRIPT }} />
      <QadsGeneratorClient />
    </>
  )
}
