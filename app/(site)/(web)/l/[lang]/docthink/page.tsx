import type { Metadata } from 'next'
import { docThink } from '@/content/assetra/docthink'
import { siteShare } from '../../_components/seo'
import { DataLabelSection } from '../../_components/DataLabel'
import { docThinkData } from '@/content/assetra/data-labels'
import { DocThinkEnd, DocThinkFacts, DocThinkFeatures, DocThinkHero, DocThinkSteps } from '../../_components/docthink/sections'

// DocThink: our AI contract check (content/assetra/docthink.ts). Its page on the AssetraDigital website;
// the app itself runs on docthink.app.
const title = `${docThink.name}: AI kontrola smluv`

export const metadata: Metadata = {
  title,
  description: docThink.description,
  ...siteShare({ path: docThink.path, title, description: docThink.description }),
}

export default function DocThinkPage() {
  return (
    <>
      <DocThinkHero />
      <DocThinkSteps />
      <DocThinkFeatures />
      <DataLabelSection label={docThinkData} num="03" />
      <DocThinkFacts />
      <DocThinkEnd />
    </>
  )
}
