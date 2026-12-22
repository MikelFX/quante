import { auth } from '@clerk/nextjs/server'
import { appHref } from '@/lib/domains'
import { LangMemo } from '@/app/(site)/_components/quante/LangMemo'
import { creatorCopy } from '../copy'
import { creatorLang } from '../lang'
import { CreatorHead } from '../CreatorHead'
import { Footer } from '@/components/cream/Footer'
import { CreatorNav } from '../CreatorNav'
import { DesignsClient } from './DesignsClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Designs' }

export default async function DesignsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const lang = await creatorLang(sp.lang)
  const t = creatorCopy(lang)
  const { userId } = await auth()
  const head = <CreatorHead title={t.dTitle} lead={t.dLead} />
  return (
    <div lang={lang}>
      <LangMemo lang={lang} />
      <CreatorNav t={t} here="designs" lang={lang} />
      <main className="cr-main">
        {userId ? <DesignsClient lang={lang} startNew={sp.new === '1'} shared={sp.shared ?? null} head={head} /> : (
          <>
            {head}
            <section className="cr-card cr-signin">
              <p>{t.signInNote}</p>
              <a className="cm-pill" href={appHref(`/login?redirect_url=${encodeURIComponent('/creator/designs')}`)}>{t.signIn}</a>
            </section>
          </>
        )}
      </main>
      <Footer lang={lang} brief />
    </div>
  )
}
