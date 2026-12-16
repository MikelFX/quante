import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { moduleBySlug, modules } from '@/content/assetra/modules'
import { SITE_LANGS, asSiteLang } from '@/lib/site-lang'
import { ModulePage } from '../../../../../_components/quante/ModulePage'
import { PAGE_META } from '../../../../../_components/quante/page-meta'
import { qgentOgImageFor, quanteShare } from '../../../../../_components/seo'

// quantecode.com/quante/<modul> in the visitor's language (proxy.ts, lib/site-lang.ts).
export const dynamicParams = false

export function generateStaticParams() {
  return SITE_LANGS.flatMap((lang) => modules.map((m) => ({ lang, modul: m.slug })))
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; modul: string }> }): Promise<Metadata> {
  const p = await params
  const lang = asSiteLang(p.lang) ?? 'cs'
  const m = moduleBySlug(p.modul, lang)
  if (!m) return {}
  const title = `${m.name}${m.status === 'dev' ? PAGE_META[lang].inDev : ''}`
  return {
    title,
    description: m.lead,
    ...quanteShare({ path: `/quante/${m.slug}`, title: `${m.name} · Quante`, description: m.lead, lang, image: m.slug === 'qgent' ? qgentOgImageFor(lang) : undefined }),
  }
}

export default async function ModuleRoute({ params }: { params: Promise<{ lang: string; modul: string }> }) {
  const p = await params
  const lang = asSiteLang(p.lang) ?? 'cs'
  const m = moduleBySlug(p.modul, lang)
  if (!m) notFound()
  return <ModulePage m={m} locale={lang} />
}
