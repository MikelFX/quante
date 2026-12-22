'use client'

// The dashboard of a new account: four clear ways to start.
import Link from 'next/link'
import { Bag } from '@/components/cream/Bag'

const STARTS = [
  { href: '/new', label: 'Describe a store', module: 'Studio', text: 'Tell us what you sell and AI builds the whole store.', primary: true },
  { href: '/qscan', label: 'Import your website', module: 'Import', text: 'Paste the address of your current store and we rebuild it here.' },
  { href: '/qads', label: 'Make an ad', module: 'Ads', text: 'Turn a product photo into ad videos and photos.' },
  { href: '/creator', label: 'Design your own look', module: 'Creator', text: 'Your logo, colors and fonts on videos and photos for your social media.' },
] as const

export function GrideetEmpty() {
  return (
    <section className="q-card q-empty gd-empty" aria-labelledby="gd-empty-title">
      <Bag size={170} />
      <p id="gd-empty-title" className="gd-empty-title">Nothing here yet</p>
      <p className="gd-empty-text">Stores, products, ads and imports will live here, sorted by brand.</p>
      <p className="gd-empty-text">
        Not sure where to start? <Link href="/start">Answer three quick questions</Link> and we’ll take you there.
      </p>
      <div className="gd-starts">
        {STARTS.map((s) => (
          <Link key={s.href} href={s.href} className={`gd-start${'primary' in s ? ' gd-start-primary' : ''}`}>
            <span className="gd-start-mod">{s.module}</span>
            <span className="gd-start-label">{s.label}</span>
            <span className="gd-start-text">{s.text}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
