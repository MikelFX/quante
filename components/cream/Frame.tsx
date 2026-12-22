import '@ad/ui/styles/cream.css'
import type { ReactNode } from 'react'
import type { SiteLang } from '@/lib/site-lang'
import { Footer } from './Footer'
import { LangMemo } from './LangMemo'
import { Nav } from './Nav'

/** The cream bar and footer around a page that is laid out by the other stylesheets (`.ad.hr`,
 *  packages/ui/styles/paper.css). `.cm-part` has no box of its own, so the bar stays sticky over the
 *  whole page. `lang`: the page speaks the visitor's language and gets the switch. */
export function CreamNav({ lang, here }: { lang?: SiteLang; here?: 'studio' | 'ads' | 'audit' | 'pricing' }) {
  return (
    <div className="cm cm-part" lang={lang ?? 'en'}>
      <Nav lang={lang} here={here} />
      {lang && <LangMemo lang={lang} />}
    </div>
  )
}

export function CreamFooter({ lang, brief }: { lang?: SiteLang; brief?: boolean }): ReactNode {
  return <div className="cm cm-part" lang={lang ?? 'en'}><Footer lang={lang} brief={brief} /></div>
}
