import type { Metadata } from 'next'
import '@ad/ui/styles/cream.css'
import './oops.css'
import { Bag } from '@/components/cream/Bag'
import { Pill } from '@/components/cream/bits'
import { Footer } from '@/components/cream/Footer'
import { Nav } from '@/components/cream/Nav'
import { appHref, siteHref } from '@/lib/domains'

export const metadata: Metadata = { title: { absolute: 'Page not found | AssetraDigital' }, robots: { index: false } }

export default function NotFound() {
  return (
    <div className="cm oops" lang="en">
      <Nav />
      <main>
        <Bag color="yellow" size={190} />
        <h1>Nothing in this bag.</h1>
        <p>This page doesn’t exist, or it has moved.</p>
        <div className="oops-act">
          <Pill href={siteHref('/')} small>To the homepage</Pill>
          <Pill href={appHref('/dashboard')} small kind="plain">My stores</Pill>
        </div>
      </main>
      <Footer brief />
    </div>
  )
}
