import type { ReactNode } from 'react'
import { Brand } from '@/components/shell/Brand'
import { Bag } from '@/components/cream/Bag'
import { siteHref } from '@/lib/domains'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './auth.css'

/** The sign-in and sign-up pages: a few words and our bag on a sheet of coloured paper, beside it
 *  Clerk's card (its look: QuanteClerk.tsx). */
export function AuthPage({ title, text, bag, children }: { title: ReactNode; text: string; bag: 'pink' | 'orange'; children: ReactNode }) {
  return (
    <div className="ad hr"><div className="hq au" data-bag={bag}>
      <section className="au-words">
        <a href={siteHref('/')} aria-label="AssetraDigital"><Brand size={24} /></a>
        <div>
          <h1 className="q-h1">{title}</h1>
          <p>{text}</p>
        </div>
        <Bag color={bag} size={210} />
      </section>
      <main className="au-card">{children}</main>
    </div></div>
  )
}
