import { QadsGeneratorClient } from './QadsGeneratorClient'
import { LIQUID_PROMISE_SCRIPT } from './liquid/promise'
import { buildMetadata } from '@/lib/seo'

export const metadata = buildMetadata({
  title: 'Qads — ad videos and photos from one product photo',
  description:
    'Add a product photo, get finished ad videos and photos with voice and captions. Seedance 2.5, Wan 3.0, Higgsfield, Qwen Image 3 and Claude in one place.',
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
