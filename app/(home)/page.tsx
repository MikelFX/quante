import type { Metadata } from 'next'
import { Hero } from './_components/Hero'
import { Nav } from './_components/Nav'

export const metadata: Metadata = {
  title: { absolute: 'AssetraDigital — We build it for you. Or give you the tools.' },
  description: 'Websites, stores, ads and audits — built by AI, owned by you.',
}

export default function HomePage() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
      </main>
    </>
  )
}
