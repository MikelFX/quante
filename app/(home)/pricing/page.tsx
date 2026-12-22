import type { Metadata } from 'next'
import { Faq } from '../_components/Faq'
import { Footer } from '../_components/Footer'
import { Nav } from '../_components/Nav'
import { Pricing } from '../_components/Pricing'
import { Talk } from '../_components/Talk'
import { homeMetadata } from '../metadata'

export const metadata: Metadata = homeMetadata({
  path: '/pricing',
  title: 'Pricing',
  description: 'Have your store built for a one-time price, or build it yourself with credits. Packages from 14 990 CZK, 12 free credits to start with the tools.',
})

export default function PricingPage() {
  return (
    <>
      <Nav here="/pricing" />
      <main>
        <Pricing />
        <Faq only={['credits', 'fail', 'own', 'hosting', 'sub']} />
      </main>
      <Footer />
      <Talk />
    </>
  )
}
