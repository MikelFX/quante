import { QuanteFooter } from '../../_components/quante/QuanteFooter'
import { QuanteHeader } from '../../_components/quante/QuanteHeader'
import { PromoBar } from '../../_components/quante/PromoBar'
import { LangMemo } from '../../_components/quante/LangMemo'
import { isCreditPromoActive } from '@/lib/credit-packs'

/** The Czech Quante pages (quantecode.com/, /quante/<modul>). */
export default function QuanteCsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PromoBar initial={isCreditPromoActive()} />
      <QuanteHeader />
      <LangMemo lang="cs" />
      <main>{children}</main>
      <QuanteFooter />
    </>
  )
}
