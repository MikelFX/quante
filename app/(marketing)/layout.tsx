import { QuanteClerk } from '@/components/auth/QuanteClerk'
import { cookies, headers } from 'next/headers'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  // The bar and the footer in the visitor's language (lib/quante-lang.ts), like the tool pages.
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return (
    <QuanteClerk>
      <div className="ad hr" id="top">
        <div className="hq qz-page">
          <CreamNav lang={locale} />
          <main>{children}</main>
          <CreamFooter lang={locale} brief />
        </div>
      </div>
    </QuanteClerk>
  )
}
