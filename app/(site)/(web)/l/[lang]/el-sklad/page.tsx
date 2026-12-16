import type { Metadata } from 'next'
import { elSklad } from '@/content/assetra/el-sklad'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { ElSkladEnd, ElSkladFacts, ElSkladFeatures, ElSkladHero, ElSkladOffice, ElSkladSteps, ElSkladTourSection } from '../../../../_components/el-sklad/sections'

// El. Sklad: our warehouse app with a barcode scanner (content/assetra/el-sklad.ts). Its page on the
// AssetraDigital website, with a phone tour of the real app.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = `${elSklad.name}: ${t('skladový systém se čtečkou čárových kódů', lang)}`
  const description = t(elSklad.description, lang)
  return { title, description, ...siteShare({ path: elSklad.path, title, description, lang }) }
}

export default async function ElSkladPage({ params }: P) {
  await pageLang(params)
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
