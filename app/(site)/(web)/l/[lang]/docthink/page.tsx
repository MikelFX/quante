import type { Metadata } from 'next'
import { docThink } from '@/content/assetra/docthink'
import { L, t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { DataLabelSection } from '../../../../_components/DataLabel'
import { docThinkData } from '@/content/assetra/data-labels'
import { DocThinkEnd, DocThinkFacts, DocThinkFeatures, DocThinkHero, DocThinkSteps } from '../../../../_components/docthink/sections'

// DocThink: our AI contract check (content/assetra/docthink.ts). Its page on the AssetraDigital website;
// the app itself runs on docthink.app.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = `${docThink.name}: ${t('AI kontrola smluv', lang)}`
  const description = t(docThink.description, lang)
  return { title, description, ...siteShare({ path: docThink.path, title, description, lang }) }
}

export default async function DocThinkPage({ params }: P) {
  await pageLang(params)
  return (
    <>
      <DocThinkHero />
      <DocThinkSteps />
      <DocThinkFeatures />
      <DataLabelSection label={L(docThinkData)} num="03" />
      <DocThinkFacts />
      <DocThinkEnd />
    </>
  )
}
