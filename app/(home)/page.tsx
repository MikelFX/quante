import { Ads } from './_components/Ads'
import { Audit } from './_components/Audit'
import { Credits } from './_components/Credits'
import { Faq } from './_components/Faq'
import { Footer } from '@/components/cream/Footer'
import { Hero } from './_components/Hero'
import { Nav } from '@/components/cream/Nav'
import { AnyBrand, Sellers, Storefront } from './_components/Stores'
import { Talk } from '@/components/cream/Talk'
import { Tools } from './_components/Tools'
import { homeMetadata } from './metadata'

export const metadata = homeMetadata({
  path: '/',
  full: 'AssetraDigital — We build it for you. Or give you the tools.',
  description: 'Websites, stores, ads and audits — built by AI, owned by you.',
})

export default function HomePage() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Tools />
        <Sellers />
        <Storefront />
        <AnyBrand />
        <Ads />
        <Audit />
        <Credits />
        <Faq />
      </main>
      <Footer />
      <Talk />
    </>
  )
}
