import { Ads } from './_components/Ads'
import { Audit } from './_components/Audit'
import { Credits } from './_components/Credits'
import { Faq } from './_components/Faq'
import { Footer } from '@/components/cream/Footer'
import { Hero } from './_components/Hero'
import { Nav } from '@/components/cream/Nav'
import { AnyBrand, Sellers, Storefront } from './_components/Stores'
import { Talk } from '@/components/cream/Talk'
import { SiteCheck } from './_components/SiteCheck'
import { Tools } from './_components/Tools'
import { homeMetadata } from './metadata'

export const metadata = homeMetadata({
  path: '/',
  // What people search for first, the brand line second (Google shows ~60 characters).
  full: 'AssetraDigital: AI store builder, ads and store audits',
  description: 'We build your online store, website or ads for you. Or open the tools and make them yourself with AI. Built by AI, owned by you.',
})

export default function HomePage() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        {/* the answer to the hero's „Check it free“, shown once a check runs (`/?web=…#audit`) */}
        <div className="cm-checked"><SiteCheck field={false} /></div>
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
