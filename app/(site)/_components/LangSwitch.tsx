'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { LANG_EVENT } from '@/lib/quante-lang'
import { usePublicPathname } from '@/components/usePublicPathname'
import { LANG_NAMES, SITE_LANGS, siteLangCookieString, type SiteLang } from '@/lib/site-lang'

const LABEL: Record<SiteLang, string> = { cs: 'Jazyk', en: 'Language', de: 'Sprache', ru: 'Язык' }

/**
 * The language switch of every public page (owner 2026-12-16: „klasický výběr ruční jazyků…
 * z angličtiny, češtiny, němčiny a ruštiny… na všech stránkách“). In the bar a small menu (the
 * current language's code), in the phone menu the four languages in a row (CSS, `.menu-tools`).
 * Each language is a plain link (Czech too: `?lang=cs` switches back) to the same page with `?lang=` — proxy.ts renders that language and
 * remembers it in the q_lang cookie (lib/site-lang.ts), so it works without JavaScript too. A click
 * also writes the cookie right away (the app pages read it) and loads the page in full, so no
 * client-side cache serves the old language.
 */
export function LangSwitch({ lang }: { lang: SiteLang }) {
  // the public address (the pre-rendered /l/<lang>/… variant reads as it, components/usePublicPathname.ts)
  const path = usePublicPathname() ?? '/'
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useId()
  useEffect(() => {
    if (!open) return
    const off = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', off)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc) }
  }, [open])
  const pick = (l: SiteLang) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    try {
      document.cookie = siteLangCookieString(l, location.protocol === 'https:')
      window.dispatchEvent(new Event(LANG_EVENT))
    } catch {}
    if (l === lang) { e.preventDefault(); setOpen(false) }
  }
  return (
    <div className="q-lang-dd" ref={box} data-open={open ? '' : undefined}>
      <button type="button" className="ib q-lang" aria-expanded={open} aria-controls={list} aria-label={`${LABEL[lang]}: ${LANG_NAMES[lang].label}`} title={LABEL[lang]} onClick={() => setOpen((o) => !o)}>
        {LANG_NAMES[lang].short}
      </button>
      <ul className="q-lang-list" id={list} hidden={!open} aria-label={LABEL[lang]}>
        {SITE_LANGS.map((l) => (
          <li key={l}>
            <a href={`${path}?lang=${l}`} hrefLang={l} lang={l} aria-current={l === lang ? 'true' : undefined} onClick={pick(l)}>
              <b>{LANG_NAMES[l].short}</b>
              <span>{LANG_NAMES[l].label}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
