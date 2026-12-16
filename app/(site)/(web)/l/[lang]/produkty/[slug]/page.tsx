import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { landingProducts, productBySlug } from '@/content/assetra/products'
import { L, t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../../_components/seo'
import { ProductLandingPage } from '../../../../../_components/products/sections'

// /produkty/<slug>: Quante, Qgent, Qads, Qails and Branka on the AssetraDigital website (owner
// 2026-12-14). Kapsa, El. Sklad and DocThink have their own pages; data in content/assetra/products.ts.
export const dynamicParams = false

export function generateStaticParams() {
  return landingProducts().map((p) => ({ slug: p.slug }))
}

type P = { params: Promise<{ lang: string; slug: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const { slug } = await params
  const p0 = productBySlug(slug)
  if (!p0?.landing) return {}
  const p = L(p0, lang)
  const title = `${p.landing!.title}: ${p.landing!.tag}`
  const description = `${p.short} ${p.status === 'dev' ? t('Ve vývoji.', lang) + ' ' : ''}${t('Produkt AssetraDigital.', lang)}`.slice(0, 155)
  return { title, description, ...siteShare({ path: p.path, title, description, lang }) }
}

export default async function ProductPage({ params }: P) {
  await pageLang(params)
  const { slug } = await params
  const p = productBySlug(slug)
  if (!p?.landing) notFound()
  return <ProductLandingPage p={{ ...p, landing: p.landing }} />
}
