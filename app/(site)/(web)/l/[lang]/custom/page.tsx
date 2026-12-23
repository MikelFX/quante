import type { Metadata } from 'next'
import { aiHero } from '@/content/assetra/ai'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteOgCard, siteShare } from '../../../../_components/seo'
import { AiAudience, AiBuilt, AiHero, AiIdeas, AiPackages, AiProcess, AiServices, AiWebOffer, AiWebShop } from '../../../../_components/ai/sections'
import { ToolsSection } from '../../../../_components/tools/ToolCards'
import { Contact } from '../../../../_components/home/sections'
import { ProductNames } from '../../../../_components/ai/ProductNames'

type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const lead = t(aiHero.lead, lang)
  return {
    title: { absolute: `${t('AI řešení a software na míru', lang)} · AssetraDigital` },
    description: lead,
    ...siteShare({ image: siteOgCard('custom', 'We build it for you. Anything with AI.'), path: '/custom', type: 'website', title: t('AI řešení a software na míru', lang), description: lead, lang }),
  }
}

/** Custom AI work, the website's homepage until 2026-12-22 (app/(home) took over `/`). */
export default async function CustomPage({ params }: P) {
  await pageLang(params)
  return (
    <>
      <AiHero />
      <ProductNames />
      <AiWebOffer />
      <AiServices />
      <AiPackages />
      <AiAudience />
      <AiIdeas />
      <ToolsSection />
      <AiBuilt />
      <AiWebShop />
      <AiProcess />
      <Contact />
    </>
  )
}
