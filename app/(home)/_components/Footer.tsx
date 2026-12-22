import { TOOLS, LINKS } from '@/content/home'
import { appHref } from '@/lib/domains'
import { Logo, Pill } from './bits'
import { Ribbon, RibbonInk } from './Ribbon'
import { tornPaths } from './torn'

const COLS = [
  { h: 'Tools', links: TOOLS.map((t) => ({ label: t.name, href: t.href })) },
  { h: 'Done for you', links: [{ label: 'Pricing', href: '/pricing' }, { label: 'Custom AI work', href: LINKS.custom }, { label: 'Websites & stores', href: '/web-eshop?lang=en' }, { label: 'Our products', href: '/produkty?lang=en' }] },
  { h: 'More', links: [{ label: 'For agencies', href: LINKS.agency }, { label: 'For AI agents', href: '/agents?lang=en' }, { label: 'What’s new', href: appHref('/changelog') }, { label: 'Log in', href: LINKS.login }] },
  { h: 'Legal', links: [{ label: 'Terms for projects', href: '/obchodni-podminky?lang=en' }, { label: 'Terms for the tools', href: appHref('/terms') }, { label: 'Privacy', href: '/ochrana-osobnich-udaju?lang=en' }, { label: 'Cookies', href: appHref('/cookies') }, { label: 'Refunds', href: appHref('/refund') }] },
]
// left to right, each bag at its own place on the ribbon (the drawing is 2000 × 520)
const PARADE = [['orange', 40, 150], ['pink', 372, 196], ['green', 700, 132], ['yellow', 1026, 190], ['blue', 1352, 128], ['lilac', 1676, 176]] as const

export function Footer({ torn = 52 }: { torn?: number }) {
  const t = tornPaths(torn)
  return (
    <footer className="cm-sec black cm-foot">
      <svg className="cm-torn" viewBox="0 0 2400 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d={t.fibre} className="fibre" /><path d={t.sheet} fill="var(--sheet)" /></svg>
      <div className="cm-in">
        <h2>Your store, <em>open everywhere.</em></h2>
        <div className="cm-act">
          <Pill href={LINKS.start}>Start for free</Pill>
          <Pill href={LINKS.contact} kind="plain" data-talk="store">Talk to us</Pill>
        </div>
      </div>
      <svg className="cm-parade" viewBox="0 0 2000 520" aria-hidden="true">
        <RibbonInk id="pi" h={520} />
        <Ribbon id="p1" ink="pi" points={[[-60, 420, 20], [60, 380, 23], [250, 400, 10], [340, 440, 9], [560, 450, 21], [690, 400, 10], [880, 370, 9], [1010, 420, 20], [1210, 440, 22], [1340, 380, 10], [1540, 360, 9], [1660, 410, 20], [1860, 420, 22], [2060, 330, 20]]} />
        {PARADE.map(([c, x, y]) => <image key={c} href={`/home/bag-${c}.svg`} x={x} y={y} width="290" height="277" />)}
      </svg>
      <div className="cm-in cm-cols">
        <div>
          <Logo />
          <p>Websites, stores, ads and audits. Built by AI, owned by you.</p>
          <a className="cm-link" href="mailto:info@assetradigital.agency">info@assetradigital.agency</a>
        </div>
        {COLS.map((c) => (
          <nav key={c.h} aria-label={c.h}>
            <h3>{c.h}</h3>
            <ul>{c.links.map((l) => <li key={l.label}><a href={l.href}>{l.label}</a></li>)}</ul>
          </nav>
        ))}
      </div>
      <div className="cm-in cm-base"><span>© {new Date().getFullYear()} AssetraDigital</span><b>Built on our software</b></div>
    </footer>
  )
}
