import type { Metadata } from 'next'
import { elSklad } from '@/content/assetra/el-sklad'
import { siteShare } from '../../_components/seo'
import { ElSkladEnd, ElSkladFacts, ElSkladFeatures, ElSkladHero, ElSkladOffice, ElSkladSteps, ElSkladTourSection } from '../../_components/el-sklad/sections'

// El. Sklad: our warehouse app with a barcode scanner (content/assetra/el-sklad.ts). Its page on the
// AssetraDigital website, with a phone tour of the real app.
const title = `${elSklad.name}: skladový systém se čtečkou čárových kódů`

export const metadata: Metadata = {
  title,
  description: elSklad.description,
  ...siteShare({ path: elSklad.path, title, description: elSklad.description }),
}

export default function ElSkladPage() {
  return (
    <>
      <ElSkladHero />
      <ElSkladTourSection />
      <ElSkladFeatures />
      <ElSkladOffice />
      <ElSkladSteps />
      <ElSkladFacts />
      <ElSkladEnd />
    </>
  )
}
