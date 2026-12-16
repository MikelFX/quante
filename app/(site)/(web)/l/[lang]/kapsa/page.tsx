import type { Metadata } from 'next'
import { kapsa } from '@/content/assetra/kapsa'
import { L, t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { DataLabelSection } from '../../../../_components/DataLabel'
import { kapsaData } from '@/content/assetra/data-labels'
import { KapsaEnd, KapsaFacts, KapsaFeatures, KapsaHero, KapsaHonest, KapsaSteps } from '../../../../_components/kapsa/sections'

// Kapsa: our AI personal-finance coach (content/assetra/kapsa.ts). Its own app and domain; this is
// its page on the AssetraDigital website.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = `${kapsa.name}: ${t('AI kouč osobních financí', lang)}`
  const description = t(kapsa.description, lang)
  return { title, description, ...siteShare({ path: kapsa.path, title, description, lang }) }
}

export default async function KapsaPage({ params }: P) {
  await pageLang(params)
  return (
    <>
      <KapsaHero />
      <KapsaFeatures />
      <KapsaSteps />
      <KapsaHonest />
      <DataLabelSection label={L(kapsaData)} num="04" />
      <KapsaFacts />
      <KapsaEnd />
    </>
  )
}
