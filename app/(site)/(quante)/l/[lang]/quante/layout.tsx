import { notFound } from 'next/navigation'
import { isSiteLang } from '@/lib/site-lang'
import { isCreditPromoActive } from '@/lib/credit-packs'
import { QuanteFooter } from '../../../../_components/quante/QuanteFooter'
import { QuanteHeader } from '../../../../_components/quante/QuanteHeader'
import { PromoBar } from '../../../../_components/quante/PromoBar'
import { LangMemo } from '../../../../_components/quante/LangMemo'

/** The Quante pages in one language (quantecode.com/, /quante/<modul>, /quante/pro-agentury). proxy.ts
 *  rewrites each address here by the visitor's language (lib/site-lang.ts); lang overrides the site
 *  wrapper's, <html lang> follows the same choice (lib/lang-script.ts). */
export default async function QuanteLangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!isSiteLang(lang)) notFound()
  return (
    <div lang={lang}>
      <PromoBar locale={lang} initial={isCreditPromoActive()} />
      <QuanteHeader locale={lang} />
      <LangMemo lang={lang} />
      <main>{children}</main>
      <QuanteFooter locale={lang} />
    </div>
  )
}
