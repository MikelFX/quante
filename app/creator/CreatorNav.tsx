import Link from 'next/link'
import { Nav } from '@/components/cream/Nav'
import { LangMemo } from '@/components/cream/LangMemo'
import type { CreatorCopy } from './copy'

export type CreatorPlace = 'make' | 'kits' | 'library'

/** The site's bar and, under it, the pages of the Creator. The editor has a bar of its own. */
export function CreatorNav({ t, here, lang }: { t: CreatorCopy; here?: CreatorPlace; lang: 'cs' | 'en' }) {
  const links: [CreatorPlace | 'editor', string, string][] = [['editor', '/creator', t.navEditor], ['kits', '/creator/designs', t.navDesigns], ['library', '/creator/library', t.navLibrary], ['make', '/creator?make=1', t.navMake]]
  return (
    <>
      <Nav here="creator" lang={lang} back={here ? links.find(([id]) => id === here)?.[1] : '/creator'} />
      <LangMemo lang={lang} />
      <nav className="cr-tabs" aria-label={t.title}>
        {links.map(([id, href, words]) => <Link key={id} href={href} aria-current={here === id ? 'page' : undefined}>{words}</Link>)}
      </nav>
    </>
  )
}
