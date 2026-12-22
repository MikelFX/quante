import { auth } from '@clerk/nextjs/server'
import { LangMemo } from '@/components/cream/LangMemo'
import { Footer } from '@/components/cream/Footer'
import { creatorCopy } from './copy'
import { creatorLang } from './lang'
import { CreatorNav } from './CreatorNav'
import { CreatorStudio } from './CreatorStudio'
import { EditorGate } from './editor/EditorGate'
import { Welcome } from './Welcome'

export const dynamic = 'force-dynamic'

/**
 * /creator is the editor: signed in, one is in it at once. `?make=1` (and an opened piece, `?job=`) is
 * the way from an upload to a finished post. Signed out there is a short page with one button; the
 * editor itself works without an account, too (`?start=1`).
 */
export default async function CreatorPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const lang = await creatorLang(sp.lang)
  const t = creatorCopy(lang)
  const { userId } = await auth()
  const make = !!(sp.make || sp.job || sp.share)
  if (!make && (userId || sp.start || sp.new)) {
    return (
      <div lang={lang}>
        <LangMemo lang={lang} />
        <h1 className="cr-sr">{t.title}</h1>
        <EditorGate lang={lang} signedIn={!!userId} design={sp.design ?? null} fresh={!!sp.new} />
      </div>
    )
  }
  return (
    <div lang={lang}>
      <CreatorNav t={t} here={make ? 'make' : undefined} lang={lang} />
      <main className="cr-main">
        {make ? <CreatorStudio lang={lang} signedIn={!!userId} initialJob={sp.job ?? null} initialDesign={sp.design ?? null} initialShare={sp.share ?? null} /> : <Welcome lang={lang} />}
      </main>
      <Footer lang={lang} brief />
    </div>
  )
}
