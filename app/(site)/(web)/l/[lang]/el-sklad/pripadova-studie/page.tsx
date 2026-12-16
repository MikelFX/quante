import type { Metadata } from 'next'
import { elSkladStudy } from '@/content/assetra/el-sklad-studie'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../../_components/seo'
import { CaseStudyPage } from '../../../../../_components/case-study/CaseStudyPage'

// El. Sklad case study (content/assetra/el-sklad-studie.ts). The customer is never named.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = t(elSkladStudy.title, lang)
  const description = t(elSkladStudy.description, lang)
  return { title, description, ...siteShare({ path: elSkladStudy.path, title, description, lang }) }
}

export default async function ElSkladStudy({ params }: P) {
  await pageLang(params)
  return <CaseStudyPage study={elSkladStudy} />
}
