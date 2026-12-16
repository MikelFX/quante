import type { Metadata } from 'next'
import { sampleContract as doc, hasLegalPlaceholders } from '@/content/assetra/legal'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { LegalDoc } from '../../../LegalDoc'

// Kept out of search results while the text still shows [placeholders] (company data not filled in yet).
// Other languages are translations; the Czech text is binding (LegalDoc says so).
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = t(doc.title, lang)
  const description = t(doc.lead, lang)
  return {
    title,
    description,
    ...siteShare({ path: '/vzorova-smlouva', title, description, lang }),
    robots: hasLegalPlaceholders(doc) ? { index: false, follow: true } : undefined,
  }
}

export default async function Page({ params }: P) {
  await pageLang(params)
  return <LegalDoc doc={doc} />
}
