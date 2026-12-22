import Link from 'next/link'
import { appHref } from '@/lib/domains'
import { Logo, Pill } from './bits'

const LINKS = [
  { href: '/#stores', label: 'Stores' },
  { href: '/#ads', label: 'Ads' },
  { href: '/#audits', label: 'Audits' },
  { href: '/pricing', label: 'Pricing' },
] as const

export function Nav({ here }: { here?: (typeof LINKS)[number]['href'] }) {
  return (
    <header className="cm-nav">
      <div className="cm-nav-in">
        <Link href="/" aria-label="AssetraDigital, home"><Logo /></Link>
        <nav aria-label="Main">
          {LINKS.map((l) => <a key={l.href} href={l.href} aria-current={here === l.href ? 'page' : undefined}>{l.label}</a>)}
        </nav>
        <a className="cm-login" href={appHref('/login')}>Log in</a>
        <Pill href={appHref('/start?lang=en')} small>Start for free</Pill>
        <details className="cm-menu">
          <summary aria-label="Menu"><i /><i /></summary>
          <div>
            {LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
            <a href={appHref('/login')}>Log in</a>
          </div>
        </details>
      </div>
    </header>
  )
}
