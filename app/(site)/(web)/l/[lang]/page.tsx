import type { Metadata } from 'next'
import { aiHero } from '@/content/assetra/ai'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../_components/seo'
import { AiAudience, AiBuilt, AiHero, AiIdeas, AiPackages, AiProcess, AiServices, AiWebOffer, AiWebShop } from '../../../_components/ai/sections'
import { Contact } from '../../../_components/home/sections'
import { ProductNames } from '../../../_components/ai/ProductNames'

type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const lead = t(aiHero.lead, lang)
  return {
    title: { absolute: `Assetra Digital — ${t('AI řešení a software na míru', lang)}` },
    description: lead,
    ...siteShare({ path: '/', type: 'website', title: t('AI řešení a software na míru', lang), description: lead, lang }),
  }
}

export default async function HomePage({ params }: P) {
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
      <AiBuilt />
      <AiWebShop />
      <AiProcess />
      <Contact num="08" />
    </>
  )
}
