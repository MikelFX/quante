import { TOOLS } from '@/content/home'
import { ConsentSettingsLink } from '@/components/consent/MarketingConsent'
import { appHref, siteHref } from '@/lib/domains'
import type { SiteLang } from '@/lib/site-lang'
import { Logo, Pill } from './bits'
import { Ribbon, RibbonInk } from './Ribbon'
import { tornPaths } from './torn'
import { FOOT, NAV } from './words'

const cols = (lang: SiteLang) => {
  const w = FOOT[lang]
  const l = `?lang=${lang}`
  return [
    { h: w.tools, links: [...TOOLS.map((t) => ({ label: t.name as string, href: siteHref(t.page) })), { label: 'Content Creator', href: appHref('/creator' + l) }] },
    { h: w.done, links: [{ label: NAV[lang].pricing, href: siteHref('/pricing') }, { label: w.custom, href: siteHref('/custom' + l) }, { label: w.web, href: siteHref('/web-eshop' + l) }, { label: w.products, href: siteHref('/produkty' + l) }] },
    { h: w.more, links: [{ label: NAV[lang].agencies, href: siteHref('/agencies') }, { label: w.founders, href: appHref('/founders' + l) }, { label: w.agents, href: siteHref('/agents' + l) }, { label: w.news, href: appHref('/changelog') }, { label: NAV[lang].login, href: appHref('/login') }] },
    { h: w.legal, links: [{ label: w.termsWork, href: siteHref('/obchodni-podminky' + l) }, { label: w.termsTools, href: appHref('/terms') }, { label: w.privacy, href: siteHref('/ochrana-osobnich-udaju' + l) }, { label: w.cookies, href: appHref('/cookies') }, { label: w.refunds, href: appHref('/refund') }] },
  ]
}
// left to right, each bag at its own place on the ribbon (the drawing is 2000 × 520)
const PARADE = [['orange', 40, 150], ['pink', 372, 196], ['green', 700, 132], ['yellow', 1026, 190], ['blue', 1352, 128], ['lilac', 1676, 176]] as const

/** The one footer of everything public. `brief` leaves out the parade of bags: under a
 *  tool, a form or a legal text it would only be long. */
export function Footer({ torn = 52, lang = 'en', brief = false }: { torn?: number; lang?: SiteLang; brief?: boolean }) {
  const t = tornPaths(torn)
  const w = FOOT[lang]
  return (
    <footer className={`cm-sec black cm-foot${brief ? ' brief' : ''}`}>
      <svg className="cm-torn" viewBox="0 0 2400 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d={t.fibre} className="fibre" /><path d={t.sheet} fill="var(--sheet)" /></svg>
      {!brief && (
        <>
          <div className="cm-in">
            <h2>{w.open} <em>{w.everywhere}</em></h2>
            <div className="cm-act">
              <Pill href={appHref(`/start?lang=${lang}`)}>{w.start}</Pill>
              <Pill href={siteHref(`/custom?lang=${lang}#kontakt`)} kind="plain" data-talk="store">{w.talk}</Pill>
            </div>
          </div>
          <svg className="cm-parade" viewBox="0 0 2000 520" aria-hidden="true">
            <RibbonInk id="pi" h={520} />
            <Ribbon id="p1" ink="pi" points={[[-60, 420, 20], [60, 380, 23], [250, 400, 10], [340, 440, 9], [560, 450, 21], [690, 400, 10], [880, 370, 9], [1010, 420, 20], [1210, 440, 22], [1340, 380, 10], [1540, 360, 9], [1660, 410, 20], [1860, 420, 22], [2060, 330, 20]]} />
            {PARADE.map(([c, x, y]) => <image key={c} href={`/home/bag-${c}.svg`} x={x} y={y} width="290" height="277" />)}
          </svg>
        </>
      )}
      <div className="cm-in cm-cols">
        <div>
          <Logo />
          <p>{w.line}</p>
          <a className="cm-link" href="mailto:info@assetradigital.agency">info@assetradigital.agency</a>
        </div>
        {cols(lang).map((c) => (
          <nav key={c.h} aria-label={c.h}>
            <h3>{c.h}</h3>
            <ul>{c.links.map((x) => <li key={x.label}><a href={x.href}>{x.label}</a></li>)}</ul>
          </nav>
        ))}
      </div>
      <div className="cm-in cm-base">
        <span>© {new Date().getFullYear()} AssetraDigital</span>
        <ConsentSettingsLink label={w.cookieSettings} />
        <b>{w.built}</b>
      </div>
    </footer>
  )
}
