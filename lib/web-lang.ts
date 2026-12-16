import { cache } from 'react'
import { isSiteLang, type SiteLang } from './site-lang'

// The language a website page is being rendered in, for server components that are not handed it
// (the sections read content through content/assetra/i18n). Every page and layout under
// app/(site)/(web)/l/[lang] calls setWebLang(lang) first; React's per-render cache keeps it apart
// between languages pre-rendered side by side. Server only.

const box = cache((): { lang: SiteLang } => ({ lang: 'cs' }))

export function setWebLang(lang: SiteLang): void {
  box().lang = lang
}

export function webLang(): SiteLang {
  return box().lang
}

/** A page's `lang` param (the variant being rendered) — also set for the components below it. */
export async function pageLang(params: Promise<{ lang: string }>): Promise<SiteLang> {
  const { lang } = await params
  const l = isSiteLang(lang) ? lang : 'cs'
  setWebLang(l)
  return l
}
