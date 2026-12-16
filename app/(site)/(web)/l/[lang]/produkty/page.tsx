import type { Metadata } from 'next'
import { productsIndex } from '@/content/assetra/products'
import { siteShare } from '../../_components/seo'
import { ProductsIndex } from '../../_components/products/sections'

// /produkty: every product we have built, each with its own page (content/assetra/products.ts).
const title = 'Naše produkty'
export const metadata: Metadata = {
  title,
  description: productsIndex.sub.slice(0, 155),
  ...siteShare({ path: '/produkty', title, description: productsIndex.sub.slice(0, 155) }),
}

export default function ProductsPage() {
  return <ProductsIndex />
}
