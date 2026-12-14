import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { landingProducts, productBySlug } from '@/content/assetra/products'
import { siteShare } from '../../../_components/seo'
import { ProductLandingPage } from '../../../_components/products/sections'

// /produkty/<slug>: Quante, Qgent, Qads, Qails and Branka on the AssetraDigital website (owner
// 2026-12-14). Kapsa, El. Sklad and DocThink have their own pages; data in content/assetra/products.ts.
export const dynamicParams = false

export function generateStaticParams() {
  return landingProducts().map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const p = productBySlug(slug)
  if (!p?.landing) return {}
  const title = `${p.landing.title}: ${p.landing.tag}`
  const description = `${p.short} ${p.status === 'dev' ? 'Ve vývoji. ' : ''}Produkt AssetraDigital.`.slice(0, 155)
  return { title, description, ...siteShare({ path: p.path, title, description }) }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = productBySlug(slug)
  if (!p?.landing) notFound()
  return <ProductLandingPage p={{ ...p, landing: p.landing }} />
}
