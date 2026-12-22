import Link from 'next/link'
import { siteHref } from '@/lib/domains'
import { Logo } from '../(home)/_components/bits'
import type { CreatorCopy } from './copy'

export function CreatorNav({ t, here, lang }: { t: CreatorCopy; here: 'studio' | 'designs'; lang: 'cs' | 'en' }) {
  const other = lang === 'cs' ? 'en' : 'cs'
  return (
    <header className="cm-nav">
      <div className="cm-nav-in">
        <a href={siteHref('/')} aria-label={`${t.navHome}, home`}><Logo /></a>
        <nav aria-label={t.title}>
          <Link href="/creator" aria-current={here === 'studio' ? 'page' : undefined}>{t.navStudio}</Link>
          <Link href="/creator/designs" aria-current={here === 'designs' ? 'page' : undefined}>{t.navDesigns}</Link>
        </nav>
        <a className="cm-login" href={`?lang=${other}`} hrefLang={other} lang={other}>{other.toUpperCase()}</a>
      </div>
    </header>
  )
}
