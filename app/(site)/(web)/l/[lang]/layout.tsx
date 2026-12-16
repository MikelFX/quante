import { notFound } from 'next/navigation'
import { LiquidBrand } from '@ad/ui/liquid'
import { SITE_LANGS, isSiteLang } from '@/lib/site-lang'
import { setWebLang } from '@/lib/web-lang'
import { WebLangProvider } from '@/content/assetra/i18n/client'
import { SiteFooter } from '../../../_components/SiteFooter'
import { SiteHeader } from '../../../_components/SiteHeader'
import { QgentWidget } from '../../../_components/qgent/QgentWidget'
import { LangMemo } from '../../../_components/quante/LangMemo'
import { jsonLdString, siteJsonLd } from '@/lib/agents/jsonld'

// The AssetraDigital website in one language (owner 2026-12-16: CS / EN / DE / RU picked by hand).
// proxy.ts rewrites every website address here by `?lang=` / the q_lang cookie (lib/site-lang.ts);
// each language is pre-rendered.
export const dynamicParams = false
export function generateStaticParams() {
  return SITE_LANGS.map((lang) => ({ lang }))
}

/** Public AssetraDigital pages: floating nav on top, footer with the giant wordmark below, the Qgent assistant. */
export default async function WebLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!isSiteLang(lang)) notFound()
  setWebLang(lang)
  return (
    <WebLangProvider lang={lang}>
      <div lang={lang} style={{ display: 'contents' }}>
        <LiquidBrand brand="ad" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(siteJsonLd()) }} />
        <SiteHeader lang={lang} />
        <LangMemo lang={lang} />
        <main>{children}</main>
        <SiteFooter />
        <QgentWidget />
      </div>
    </WebLangProvider>
  )
}
