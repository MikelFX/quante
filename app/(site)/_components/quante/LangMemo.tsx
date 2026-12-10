'use client'
import { useEffect } from 'react'
import { LANG_EVENT, langCookieString, type QuanteLang } from '@/lib/quante-lang'

/** Remembers the language of the Quante page being read (lib/quante-lang.ts), so /start and the
 *  Quante header of the app pages answer in it — before and after sign-up. Renders nothing. */
export function LangMemo({ lang }: { lang: QuanteLang }) {
  useEffect(() => {
    try {
      document.cookie = langCookieString(lang, location.protocol === 'https:')
      window.dispatchEvent(new Event(LANG_EVENT))
    } catch {}
  }, [lang])
  return null
}
