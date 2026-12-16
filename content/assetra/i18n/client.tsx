'use client'

// The website's language in client components: WebLangProvider (in the website layout) + useWebT().
// Only the client components' own rows go into the browser (./client-rows); content they show comes
// translated from the server as props.

import { createContext, useContext, useMemo } from 'react'
import { dict, tr, trf } from '@/lib/web-i18n'
import type { SiteLang } from '@/lib/site-lang'
import { ROWS_CLIENT } from './client-rows'

const CLIENT_DICT = dict(ROWS_CLIENT)
const WebLangContext = createContext<SiteLang>('cs')

export function WebLangProvider({ lang, children }: { lang: SiteLang; children: React.ReactNode }) {
  return <WebLangContext.Provider value={lang}>{children}</WebLangContext.Provider>
}

export function useWebLang(): SiteLang {
  return useContext(WebLangContext)
}

export function useWebT() {
  const lang = useWebLang()
  return useMemo(
    () => ({
      lang,
      t: (cs: string) => tr(CLIENT_DICT, lang, cs),
      tf: (cs: string, vars: Record<string, string | number>) => trf(CLIENT_DICT, lang, cs, vars),
    }),
    [lang],
  )
}
