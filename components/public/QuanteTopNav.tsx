// One header for Quante (owner 2026-12-10: „/qads má jinou, anglickou navigaci než úvod“): the app's
// tool pages (/qads, /qscan, /qgent) show the very nav of the Quante overview (QuanteHeader) in the
// visitor's language (lib/quante-lang.ts). The header is design-system markup (.ad, FloatingNav);
// `.ad-bar` keeps the wrapper out of the layout (display: contents) so the nav stays sticky over
// the whole page and paints no page background of its own (styles in packages/ui/styles/assetra.css).
import '@ad/ui/styles/assetra.css'
import '../../app/(site)/site.css'
import { QuanteHeader } from '../../app/(site)/_components/quante/QuanteHeader'
import { LangMemo } from '../../app/(site)/_components/quante/LangMemo'
import type { QuanteLang } from '@/lib/quante-lang'

export function QuanteTopNav({ locale }: { locale: QuanteLang }) {
  return (
    <div className="ad ad-q ad-bar" lang={locale}>
      <QuanteHeader locale={locale} />
      <LangMemo lang={locale} />
    </div>
  )
}
