import { appHref, siteHref } from '@/lib/domains'
import type { SiteLang } from '@/lib/site-lang'
import { Account } from './Account'
import { Logo, Pill } from './bits'
import { LangSwitch } from './LangSwitch'
import { NAV } from './words'

type Page = 'studio' | 'ads' | 'creator' | 'audit' | 'pricing'
const BAR = ['studio', 'ads', 'creator', 'audit', 'pricing'] as const
/** The phone menu has room for the pages that are not in the bar. */
const MENU = ['studio', 'ads', 'creator', 'audit', 'edit', 'sandbox', 'pricing', 'agencies'] as const
/** Content Creator has no page of its own on the website: the tool itself, on the app's host, opens with one. */
const to = (p: (typeof BAR | typeof MENU)[number], lang: SiteLang) => (p === 'creator' ? appHref(`/creator?lang=${lang}`) : siteHref(`/${p}`))

/** The one bar of everything public (owner 2026-12-22): the website, the tools, sign-in and the legal
 *  pages. `lang` is given by the pages that speak the visitor's language; they also get the switch.
 *  Signed in, the account stands where „Log in“ and „Start for free“ do (Account.tsx). `back`: where
 *  signing in from this page leads back to. */
export function Nav({ here, lang, back }: { here?: Page | `/${Page}`; lang?: SiteLang; back?: string }) {
  const l = lang ?? 'en'
  const w = NAV[l]
  const at = here?.replace('/', '')
  const login = appHref(back ? `/login?redirect_url=${encodeURIComponent(back)}` : '/login')
  return (
    <header className="cm-nav">
      <div className="cm-nav-in">
        <a href={siteHref('/')} aria-label={w.home}><Logo /></a>
        <nav aria-label={w.label}>
          {BAR.map((p) => <a key={p} href={to(p, l)} aria-current={at === p ? 'page' : undefined}>{w[p]}</a>)}
        </nav>
        <div className="cm-nav-end">
          {lang && <LangSwitch lang={lang} />}
          <a className="cm-login" href={login}>{w.login}</a>
        </div>
        <Pill href={appHref(`/start?lang=${l}`)} small>{w.start}</Pill>
        <Account lang={l} credits={at === 'creator'} />
        <details className="cm-menu">
          <summary aria-label="Menu"><i /><i /></summary>
          <div>
            {MENU.map((p) => <a key={p} href={to(p, l)}>{w[p]}</a>)}
            <a className="cm-login" href={login}>{w.login}</a>
            {lang && <LangSwitch lang={lang} row />}
          </div>
        </details>
      </div>
    </header>
  )
}
