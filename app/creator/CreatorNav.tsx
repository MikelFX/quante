import Link from 'next/link'
import { Nav } from '@/components/cream/Nav'
import { LangMemo } from '@/components/cream/LangMemo'
import type { CreatorCopy } from './copy'

/** The site's bar and, under it, the two pages of the Creator. */
export function CreatorNav({ t, here, lang }: { t: CreatorCopy; here: 'studio' | 'designs'; lang: 'cs' | 'en' }) {
  return (
    <>
      <Nav lang={lang} />
      <LangMemo lang={lang} />
      <nav className="cr-tabs" aria-label={t.title}>
        <Link href="/creator" aria-current={here === 'studio' ? 'page' : undefined}>{t.navStudio}</Link>
        <Link href="/creator/designs" aria-current={here === 'designs' ? 'page' : undefined}>{t.navDesigns}</Link>
      </nav>
    </>
  )
}
