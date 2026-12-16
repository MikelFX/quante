'use client'
import { useEffect } from 'react'
import { LANG_EVENT } from '@/lib/quante-lang'
import { siteLangCookieString, type SiteLang } from '@/lib/site-lang'

/** Remembers the language of the Quante page being read (lib/quante-lang.ts), so /start and the
 *  Quante header of the app pages answer in it — before and after sign-up. Renders nothing. */
export function LangMemo({ lang }: { lang: SiteLang }) {
  useEffect(() => {
    try {
      // The app pages read German and Russian in English for now (lib/quante-lang.ts asLang): their
      // English must not overwrite the visitor's own choice.
      if (lang === 'en' && /(?:^|;\s*)q_lang=(de|ru)(?:;|$)/.test(document.cookie)) return
      document.cookie = siteLangCookieString(lang, location.protocol === 'https:')
      window.dispatchEvent(new Event(LANG_EVENT))
    } catch {}
  }, [lang])
  return null
}
