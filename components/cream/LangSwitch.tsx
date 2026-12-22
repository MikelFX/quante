'use client'

import { useEffect, useRef } from 'react'
import { usePublicPathname } from '@/components/usePublicPathname'
import { LANG_EVENT } from '@/lib/quante-lang'
import { LANG_NAMES, SITE_LANGS, siteLangCookieString, type SiteLang } from '@/lib/site-lang'
import { NAV } from './words'

/**
 * The language switch of the pages in four languages (owner 2026-12-16: „klasický výběr ruční jazyků…
 * z angličtiny, češtiny, němčiny a ruštiny“). In the bar a small menu with the current language's
 * code, in the phone menu the four in a row (`row`). Each language is a plain link to the same page
 * with `?lang=` — proxy.ts renders that language and remembers it in the q_lang cookie
 * (lib/site-lang.ts), so it works without JavaScript. A click also writes the cookie right away (the
 * app pages read it) and loads the page in full, so no client-side cache serves the old language.
 */
export function LangSwitch({ lang, row = false }: { lang: SiteLang; row?: boolean }) {
  // the public address (the pre-rendered /l/<lang>/… variant reads as it, components/usePublicPathname.ts)
  const path = usePublicPathname() ?? '/'
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (row) return
    const shut = (e: Event) => {
      const b = box.current
      if (!b?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !b.contains(e.target as Node)) b.open = false
    }
    document.addEventListener('pointerdown', shut)
    document.addEventListener('keydown', shut)
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut) }
  }, [row])
  const pick = (l: SiteLang) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    try {
      document.cookie = siteLangCookieString(l, location.protocol === 'https:')
      window.dispatchEvent(new Event(LANG_EVENT))
    } catch {}
    if (l === lang) { e.preventDefault(); if (box.current) box.current.open = false }
  }
  const links = SITE_LANGS.map((l) => (
    <a key={l} href={`${path}?lang=${l}`} hrefLang={l} lang={l} aria-current={l === lang ? 'true' : undefined} aria-label={LANG_NAMES[l].label} onClick={pick(l)}>
      <b>{LANG_NAMES[l].short}</b>
      {!row && <span>{LANG_NAMES[l].label}</span>}
    </a>
  ))
  if (row) return <div className="cm-langs" role="group" aria-label={NAV[lang].language}>{links}</div>
  return (
    <details className="cm-lang" ref={box}>
      <summary aria-label={`${NAV[lang].language}: ${LANG_NAMES[lang].label}`}>{LANG_NAMES[lang].short}</summary>
      <div>{links}</div>
    </details>
  )
}
