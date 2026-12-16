import type { Metadata } from 'next'
import { AGENCY_PAGE } from '@/content/assetra/modules'
import { SITE_LANGS, asSiteLang } from '@/lib/site-lang'
import { AgencyPage } from '../../../../../_components/quante/AgencyPage'
import { PAGE_META } from '../../../../../_components/quante/page-meta'
import { quanteShare } from '../../../../../_components/seo'

// quantecode.com/quante/pro-agentury: the Agency plan apart from the credit pricing (owner
// 2026-12-16), in the visitor's language (proxy.ts, lib/site-lang.ts).
export const dynamicParams = false
export const generateStaticParams = () => SITE_LANGS.map((lang) => ({ lang }))

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = asSiteLang((await params).lang) ?? 'cs'
  const { agencyTitle: title, agencyDescription: description } = PAGE_META[lang]
  return { title: { absolute: title }, description, ...quanteShare({ path: AGENCY_PAGE, title, description, lang }) }
}

export default async function AgencyRoute({ params }: { params: Promise<{ lang: string }> }) {
  return <AgencyPage locale={asSiteLang((await params).lang) ?? 'cs'} />
}
