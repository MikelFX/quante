import { appHref, siteHref } from '@/lib/domains'
import type { SiteLang } from '@/lib/site-lang'
import { Logo, Pill } from './bits'
import { LangSwitch } from './LangSwitch'
import { NAV } from './words'

type Page = 'studio' | 'ads' | 'audit' | 'pricing'
const BAR = ['studio', 'ads', 'audit', 'pricing'] as const
/** The phone menu has room for the pages that are not in the bar. */
const MENU = ['studio', 'ads', 'audit', 'edit', 'sandbox', 'pricing', 'agencies'] as const

/** The one bar of everything public (owner 2026-12-22): the website, the tools, sign-in and the legal
 *  pages. `lang` is given by the pages that speak the visitor's language; they also get the switch. */
export function Nav({ here, lang }: { here?: Page | `/${Page}`; lang?: SiteLang }) {
  const l = lang ?? 'en'
  const w = NAV[l]
  const at = here?.replace('/', '')
  return (
    <header className="cm-nav">
      <div className="cm-nav-in">
        <a href={siteHref('/')} aria-label={w.home}><Logo /></a>
        <nav aria-label={w.label}>
          {BAR.map((p) => <a key={p} href={siteHref(`/${p}`)} aria-current={at === p ? 'page' : undefined}>{w[p]}</a>)}
        </nav>
        <div className="cm-nav-end">
          {lang && <LangSwitch lang={lang} />}
          <a className="cm-login" href={appHref('/login')}>{w.login}</a>
        </div>
        <Pill href={appHref(`/start?lang=${l}`)} small>{w.start}</Pill>
        <details className="cm-menu">
          <summary aria-label="Menu"><i /><i /></summary>
          <div>
            {MENU.map((p) => <a key={p} href={siteHref(`/${p}`)}>{w[p]}</a>)}
            <a href={appHref('/login')}>{w.login}</a>
            {lang && <LangSwitch lang={lang} row />}
          </div>
        </details>
      </div>
    </header>
  )
}
