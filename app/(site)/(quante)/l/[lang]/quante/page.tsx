import type { Metadata } from 'next'
import { quanteIntroFor } from '@/content/assetra/modules'
import { SITE_LANGS, asSiteLang } from '@/lib/site-lang'
import { QuanteOverview } from '../../../../_components/quante/QuanteOverview'
import { PAGE_META } from '../../../../_components/quante/page-meta'
import { quanteShare } from '../../../../_components/seo'

// quantecode.com/ (proxy.ts renders the app host's root here, in the visitor's language): every Quante
// product and how they connect. The canonical URL is the root of the app host (+ ?lang= for a language).
export const dynamicParams = false
export const generateStaticParams = () => SITE_LANGS.map((lang) => ({ lang }))

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = asSiteLang((await params).lang) ?? 'cs'
  const t = PAGE_META[lang]
  const intro = quanteIntroFor(lang)
  return {
    title: { absolute: t.homeTitle },
    description: intro.sub + t.homeTail,
    ...quanteShare({ path: '/', title: t.homeTitle, description: intro.sub, lang }),
  }
}

// The news section reads the changelog: refresh the page every 10 minutes (and on every admin change).
export const revalidate = 600

export default async function QuantePage({ params }: { params: Promise<{ lang: string }> }) {
  return <QuanteOverview locale={asSiteLang((await params).lang) ?? 'cs'} />
}
