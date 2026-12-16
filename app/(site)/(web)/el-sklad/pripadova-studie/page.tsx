import type { Metadata } from 'next'
import { elSkladStudy } from '@/content/assetra/el-sklad-studie'
import { siteShare } from '../../../_components/seo'
import { ElSkladStudyPage } from '../../../_components/el-sklad/study'

// El. Sklad case study (content/assetra/el-sklad-studie.ts). The customer is never named.
export const metadata: Metadata = {
  title: elSkladStudy.title,
  description: elSkladStudy.description,
  ...siteShare({ path: elSkladStudy.path, title: elSkladStudy.title, description: elSkladStudy.description }),
}

export default function ElSkladStudy() {
  return <ElSkladStudyPage />
}
