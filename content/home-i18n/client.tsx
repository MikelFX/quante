'use client'

// The homepage's language in client components: HomeLangProvider (in the app/(home)/l/[lang] layout) +
// useHomeT(). Only the client components' own rows go into the browser (./client-rows).

import { createContext, useContext, useMemo } from 'react'
import { creditWord, homeDict, homeTr, homeTx, withLang } from '@/lib/home-i18n'
import type { SiteLang } from '@/lib/site-lang'
import { ROWS_CLIENT } from './client-rows'

const CLIENT_DICT = homeDict(ROWS_CLIENT)
const Ctx = createContext<SiteLang>('en')

export function HomeLangProvider({ lang, children }: { lang: SiteLang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>
}

export function useHomeT() {
  const lang = useContext(Ctx)
  return useMemo(() => ({
    lang,
    t: (en: string) => homeTr(CLIENT_DICT, lang, en),
    tx: <T,>(v: T): T => homeTx(CLIENT_DICT, lang, v),
    cr: (n: number) => `${n} ${creditWord(n, lang)}`,
    href: (h: string) => withLang(h, lang),
  }), [lang])
}
