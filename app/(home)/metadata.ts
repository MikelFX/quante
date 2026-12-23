import type { Metadata } from 'next'
import type { ToolPath } from '@/content/tools'
import { t } from '@/content/home-i18n'
import { SITE_ORIGIN } from '@/lib/domains'
import { homePageLang } from '@/lib/home-lang'
import { OG_LOCALE, SITE_LANGS, langAlternates, langUrl, type SiteLang } from '@/lib/site-lang'

type Opts = { path: '/' | '/pricing' | ToolPath; title?: string; full?: string; description: string; og?: string; ogAlt?: string }

/** Title, description, canonical address, hreflang and share card of one page in one language. The
 *  English words are the keys of the translations (content/home-i18n). `og` = the page's own card in
 *  public/home/ (scripts: project files, assetra-kremovy-web/zdroje). /pricing is English only
 *  (`langs: false`) until the pricing pages are merged. */
export function homeMeta({ path, title, full, description, og = 'og', ogAlt = 'We build it for you. Or give you the tools.' }: Opts, lang: SiteLang, langs = true): Metadata {
  const share = full ? t(full) : `${t(title ?? '')} · AssetraDigital`
  const desc = t(description)
  const abs = (p: string) => SITE_ORIGIN + (p === '/' ? '' : p.startsWith('/?') ? p.slice(1) : p)
  const url = abs(langs ? langUrl(path, lang) : path)
  const languages = langs ? Object.fromEntries(Object.entries(langAlternates(path)).map(([k, v]) => [k, abs(v)])) : undefined
  return {
    title: { absolute: share },
    description: desc,
    alternates: { canonical: url, ...(languages && { languages }) },
    openGraph: {
      title: share, description: desc, url, siteName: 'AssetraDigital', locale: OG_LOCALE[lang],
      ...(langs && { alternateLocale: SITE_LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]) }),
      type: 'website', images: [{ url: `/home/${og}.jpg`, width: 1200, height: 630, alt: t(ogAlt) }],
    },
    twitter: { card: 'summary_large_image', title: share, description: desc, images: [`/home/${og}.jpg`] },
  }
}

/** `generateMetadata` of a page under app/(home)/l/[lang]. */
export const homeMetadata = (opts: Opts) => async ({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> => homeMeta(opts, await homePageLang(params))
