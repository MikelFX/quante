import { QuanteClerk } from '@/components/auth/QuanteClerk'
import { cookies, headers } from 'next/headers'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  // The Quante pages' own header in the visitor's language (lib/quante-lang.ts), like /qscan and /qbox.
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return (
    <QuanteClerk>
      <div className="ad hr qz-root">
        <div className="hq qnt-public qlg" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <CreamNav lang={locale} />

          <main style={{ flex: 1 }}>
            {children}
          </main>

          <CreamFooter lang={locale} brief />
        </div>
      </div>
    </QuanteClerk>
  )
}
