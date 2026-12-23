import type { Metadata } from 'next'
import { hero } from '@/content/assetra/site'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteOgCard, siteShare } from '../../../../_components/seo'
import { ToolsSection } from '../../../../_components/tools/ToolCards'
import { Contact, Contract, Hero, Paths, PricingSection, Process, Services } from '../../../../_components/home/sections'

// Web & Eshop — the former homepage (until 2026-10-26): websites and e-shops built for a monthly
// fee, or yourself with our tools.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const lead = t(hero.lead, lang)
  return {
    title: t('Web & Eshop — bez vstupní investice', lang),
    description: lead,
    ...siteShare({ image: siteOgCard('web-eshop', 'A website or store, nothing upfront.'), path: '/web-eshop', title: t('Web nebo e-shop bez vstupní investice', lang), description: lead, lang }),
  }
}

export default async function WebShopPage({ params }: P) {
  await pageLang(params)
  return (
    <>
      <Hero />
      <Paths />
      <Services />
      <Contract />
      <PricingSection />
      <Process />
      <ToolsSection />
      <Contact />
    </>
  )
}
