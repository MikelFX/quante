import Link from 'next/link'
import { siteHref } from '@/lib/domains'
import { Logo } from '../(home)/_components/bits'
import type { CreatorCopy } from './copy'

export type CreatorPlace = 'studio' | 'designs' | 'library'

export function CreatorNav({ t, here, lang }: { t: CreatorCopy; here: CreatorPlace; lang: 'cs' | 'en' }) {
  const other = lang === 'cs' ? 'en' : 'cs'
  const links: [CreatorPlace, string, string][] = [['studio', '/creator', t.navStudio], ['designs', '/creator/designs', t.navDesigns], ['library', '/creator/library', t.navLibrary]]
  return (
    <header className="cm-nav">
      <div className="cm-nav-in">
        <a href={siteHref('/')} aria-label={`${t.navHome}, home`}><Logo /></a>
        <nav aria-label={t.title}>
          {links.map(([id, href, words]) => <Link key={id} href={href} aria-current={here === id ? 'page' : undefined}>{words}</Link>)}
        </nav>
        <a className="cm-login" href={`?lang=${other}`} hrefLang={other} lang={other}>{other.toUpperCase()}</a>
      </div>
    </header>
  )
}
