import type { Metadata } from 'next'
import { Faq } from '../_components/Faq'
import { Footer } from '@/components/cream/Footer'
import { Nav } from '@/components/cream/Nav'
import { PriceList } from '../_components/PriceList'
import { Pricing } from '../_components/Pricing'
import { Receipt } from '../_components/Receipt'
import { Talk } from '@/components/cream/Talk'
import { COST, MONTHLY, PLANS } from '@/content/home'
import { homeMeta } from '../metadata'

export const metadata: Metadata = homeMeta({
  path: '/pricing',
  title: 'Pricing: websites, stores and tool credits',
  description: `Have your store built once from ${PLANS[0].price} CZK or monthly from ${MONTHLY.plans[1].price} CZK with nothing upfront, or build it yourself with credits. ${COST.free} are free.`,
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
