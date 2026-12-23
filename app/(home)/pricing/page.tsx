import type { Metadata } from 'next'
import { Faq } from '../_components/Faq'
import { Footer } from '@/components/cream/Footer'
import { Nav } from '@/components/cream/Nav'
import { PriceList } from '../_components/PriceList'
import { Pricing } from '../_components/Pricing'
import { Receipt } from '../_components/Receipt'
import { Talk } from '@/components/cream/Talk'
import { homeMeta } from '../metadata'

export const metadata: Metadata = homeMeta({
  path: '/pricing',
  title: 'Pricing: store packages and tool credits',
  description: 'Have your store built for a one-time price, or build it yourself with credits. Packages from 14 990 CZK, 12 free credits to start with the tools.',
}, 'en', false)

export default function PricingPage() {
  return (
    <>
      <Nav here="/pricing" />
      <main>
        <Pricing />
        <Receipt />
        <PriceList />
        <Faq only={['credits', 'fail', 'own', 'hosting', 'sub']} />
      </main>
      <Footer />
      <Talk />
    </>
  )
}
