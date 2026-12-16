import type { Metadata } from 'next'
import { productsIndex } from '@/content/assetra/products'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { ProductsIndex } from '../../../../_components/products/sections'

// /produkty: every product we have built, each with its own page (content/assetra/products.ts).
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = t('Naše produkty', lang)
  const description = t(productsIndex.sub, lang).slice(0, 155)
  return { title, description, ...siteShare({ path: '/produkty', title, description, lang }) }
}

export default async function ProductsPage({ params }: P) {
  await pageLang(params)
  return <ProductsIndex />
}
