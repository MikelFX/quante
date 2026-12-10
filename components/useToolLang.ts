'use client'
import { useSyncExternalStore } from 'react'
import { LANG_EVENT, isToolPath, langFromCookie, type QuanteLang } from '@/lib/quante-lang'

const subscribe = (cb: () => void) => {
  window.addEventListener(LANG_EVENT, cb)
  return () => window.removeEventListener(LANG_EVENT, cb)
}
const read = () => { try { return langFromCookie(document.cookie) } catch { return null } }

/** On the Quante tool pages (/start, /qads, /qscan, /qgent) the language the visitor reads Quante
 *  in (lib/quante-lang.ts); null elsewhere and on the server, where the caller's default stands. */
export function useToolLang(pathname: string): QuanteLang | null {
  const lang = useSyncExternalStore(subscribe, read, () => null)
  return isToolPath(pathname) ? lang : null
}
