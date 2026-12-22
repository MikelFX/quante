import { auth } from '@clerk/nextjs/server'
import { creatorCopy } from './copy'
import { creatorLang } from './lang'
import { Footer } from '@/components/cream/Footer'
import { CreatorNav } from './CreatorNav'
import { CreatorStudio } from './CreatorStudio'

export const dynamic = 'force-dynamic'

export default async function CreatorPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const lang = await creatorLang(sp.lang)
  const t = creatorCopy(lang)
  const { userId } = await auth()
  return (
    <div lang={lang}>
      <CreatorNav t={t} here="studio" lang={lang} />
      <main className="cr-main">
        <header className="cr-head">
          <h1>{t.title}</h1>
          <p>{t.lead}</p>
        </header>
        <CreatorStudio lang={lang} signedIn={!!userId} initialJob={sp.job ?? null} initialDesign={sp.design ?? null} initialShare={sp.share ?? null} />
      </main>
      <Footer lang={lang} brief />
    </div>
  )
}
