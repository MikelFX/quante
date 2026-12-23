import { cache } from 'react'
import { isSiteLang, type SiteLang } from './site-lang'

// The language a page of app/(home) is being rendered in, for server components that are not handed
// it. Every page and the layout under app/(home)/l/[lang] call setHomeLang(lang) first; React's
// per-render cache keeps the pre-rendered languages apart. /pricing is still English (no variant),
// so the default is English. Server only.

const box = cache((): { lang: SiteLang } => ({ lang: 'en' }))

export function setHomeLang(lang: SiteLang): void {
  box().lang = lang
}

export function homeLang(): SiteLang {
  return box().lang
}

/** A page's `lang` param — also set for the components below it. */
export async function homePageLang(params: Promise<{ lang: string }>): Promise<SiteLang> {
  const { lang } = await params
  const l = isSiteLang(lang) ? lang : 'cs'
  setHomeLang(l)
  return l
}
