import { QuanteClerk } from '@/components/auth/QuanteClerk'
import { SiteFooter } from '@/components/SiteFooter'
import { cookies, headers } from 'next/headers'
import { QuanteTopNav } from '@/components/public/QuanteTopNav'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { HranaLight } from '../(site)/_components/HranaLight'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  // The Quante pages' own header in the visitor's language (lib/quante-lang.ts), like /qscan and /qbox.
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return (
    <QuanteClerk>
      {/* „Hrana“ glass like the Quante pages (CLAUDE.md §13zu) */}
      <div className="ad hr qz-root">
        <div className="ad-q hq qnt-public qp-dark qlg" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <HranaLight />
          <QuanteTopNav locale={locale} />

          <main style={{ flex: 1 }}>
            {children}
          </main>

          <SiteFooter />
        </div>
      </div>
    </QuanteClerk>
  )
}
