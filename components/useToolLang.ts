'use client'
import { useSyncExternalStore } from 'react'
import { LANG_EVENT, isToolPath, siteLangFromCookie } from '@/lib/quante-lang'
import type { SiteLang } from '@/lib/site-lang'

const subscribe = (cb: () => void) => {
  window.addEventListener(LANG_EVENT, cb)
  return () => window.removeEventListener(LANG_EVENT, cb)
}
const read = () => { try { return siteLangFromCookie(document.cookie) } catch { return null } }

/** On the Quante tool pages (/start, /qads, /qscan, /qgent) the language the visitor reads Quante
 *  in (lib/quante-lang.ts), German and Russian included; null elsewhere and on the server, where the caller's default stands. */
export function useToolLang(pathname: string): SiteLang | null {
  const lang = useSyncExternalStore(subscribe, read, () => null)
  return isToolPath(pathname) ? lang : null
}
