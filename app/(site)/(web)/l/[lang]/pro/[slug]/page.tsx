import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { proPage, proPages } from '@/content/assetra/pro'
import { tf } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../../_components/seo'
import { ProPageView } from '../../../../../_components/pro/sections'

// Personal page for one business we write to (content/assetra/pro.ts, owner 2026-12-18): its current
// website next to our proposal. Never indexed, never in the sitemap or a menu — the link goes out in
// our message to that business only.
type P = { params: Promise<{ lang: string; slug: string }> }

export const dynamicParams = false
export function generateStaticParams() {
  return proPages.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const page = proPage((await params).slug)
  if (!page) return {}
  const title = tf('Nový web pro {company}', { company: page.company }, lang)
  const path = '/pro/' + page.slug
  const share = siteShare({ path, title, description: title, lang })
  return { title, ...share, robots: { index: false, follow: false, nocache: true } }
}

export default async function ProPage({ params }: P) {
  await pageLang(params)
  const page = proPage((await params).slug)
  if (!page) notFound()
  return <ProPageView page={page} />
}
