import { notFound } from 'next/navigation'
import { SITE_LANGS, isSiteLang } from '@/lib/site-lang'
import { setHomeLang } from '@/lib/home-lang'
import { HomeLangProvider } from '@/content/home-i18n/client'

// The homepage and the tool pages in one language (owner 2026-12-23: Czech first, EN / DE / RU by
// the switch). proxy.ts rewrites /, /studio, /ads, /audit, /edit, /sandbox and /agencies here by
// `?lang=` / the q_lang cookie (lib/site-lang.ts); each language is pre-rendered.
export const dynamicParams = false
export function generateStaticParams() {
  return SITE_LANGS.map((lang) => ({ lang }))
}

export default async function HomeLangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!isSiteLang(lang)) notFound()
  setHomeLang(lang)
  return (
    <HomeLangProvider lang={lang}>
      <div lang={lang} style={{ display: 'contents' }}>{children}</div>
    </HomeLangProvider>
  )
}
