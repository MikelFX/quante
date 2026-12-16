'use client'
import { useEffect } from 'react'
import { carryLang } from '@/lib/lang-carry'

/** Adds the page's language to links that lead to our other domain, when they are followed
 *  (lib/lang-carry.ts). A capture listener, so every link counts, also ones rendered later. */
export function LangCarry() {
  useEffect(() => {
    const fix = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      // only pages in the visitor's language (lib/lang-script.ts marks them); the English-only app does not overrule a choice
      if (!a || !document.documentElement.hasAttribute('data-lang-picked')) return
      const next = carryLang(a.href, location.hostname, document.documentElement.lang)
      if (next) a.href = next
    }
    document.addEventListener('click', fix, true)
    document.addEventListener('auxclick', fix, true)
    document.addEventListener('contextmenu', fix, true)
    return () => {
      document.removeEventListener('click', fix, true)
      document.removeEventListener('auxclick', fix, true)
      document.removeEventListener('contextmenu', fix, true)
    }
  }, [])
  return null
}
