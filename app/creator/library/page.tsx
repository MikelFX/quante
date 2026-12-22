import { auth } from '@clerk/nextjs/server'
import { PRESET_DESIGNS } from '@/lib/creator/model'
import { LangMemo } from '@/app/(site)/_components/quante/LangMemo'
import { creatorCopy } from '../copy'
import { designCopy } from '../copy-design'
import { CreatorHead } from '../CreatorHead'
import { creatorLang } from '../lang'
import { CreatorNav } from '../CreatorNav'
import { LibraryClient } from './LibraryClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Library' }

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const lang = await creatorLang(sp.lang)
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const { userId } = await auth()
  return (
    <div lang={lang}>
      <LangMemo lang={lang} />
      <CreatorNav t={t} here="library" lang={lang} />
      <main className="cr-main">
        <CreatorHead title={d.lTitle} lead={d.lLead} action={<a className="cm-pill plain sm" href="/creator/designs">{d.lOffer}</a>} />
        <LibraryClient lang={lang} signedIn={!!userId} open={sp.d ?? null} presets={PRESET_DESIGNS.map(({ id, name, description, tone, kit }) => ({ id, name, description, tone, kit }))} />
      </main>
    </div>
  )
}
