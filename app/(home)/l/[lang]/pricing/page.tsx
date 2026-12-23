import { Faq } from '../../../_components/Faq'
import { Footer } from '@/components/cream/Footer'
import { Nav } from '@/components/cream/Nav'
import { PriceList } from '../../../_components/PriceList'
import { Pricing } from '../../../_components/Pricing'
import { Receipt } from '../../../_components/Receipt'
import { Talk } from '@/components/cream/Talk'
import { COST, MONTHLY, PLANS } from '@/content/home'
import { homePageLang } from '@/lib/home-lang'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({
  path: '/pricing',
  title: 'Pricing: websites, stores and tool credits',
  description: `Have your store built once from ${PLANS[0].price} CZK or monthly from ${MONTHLY.plans[1].price} CZK with nothing upfront, or build it yourself with credits. ${COST.free} are free.`,
})

export default async function PricingPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  return (
    <>
      <Nav here="/pricing" lang={lang} />
      <main>
        <Pricing />
        <Receipt />
        <PriceList />
        <Faq only={['credits', 'fail', 'own', 'hosting', 'sub']} />
      </main>
      <Footer lang={lang} />
      <Talk />
    </>
  )
}
