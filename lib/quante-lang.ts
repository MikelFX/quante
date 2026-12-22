// The language a visitor reads Quante in (owner 2026-12-10: „z české stránky se začíná anglicky“).
// The Quante overview is Czech at quantecode.com/ and English at /en; whichever one the visitor
// last read is remembered in the first-party cookie `q_lang` on quantecode.com (a preference they
// chose by reading or by the CS/EN switch — no consent needed, named in the cookie policy). The
// app pages that a visitor reaches from the overview before and right after sign-up (/start, the
// shared Quante header on /qads, /qscan, /qgent) read it, so the language holds through sign-up:
// Clerk's sign-up runs on the same host and leaves the cookie alone. Pure: no I/O.

import { isSiteLang, type SiteLang } from './site-lang'

export type QuanteLang = 'cs' | 'en'

export const LANG_COOKIE = 'q_lang'
/** A year: the choice stays until the visitor switches. */
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** cs / en; German and Russian (the website's languages since 2026-12-16, lib/site-lang.ts) read the
 *  app pages in English until those pages are translated too. */
export const asLang = (v: unknown): QuanteLang | null => (v === 'cs' || v === 'en' ? v : v === 'de' || v === 'ru' ? 'en' : null)

/**
 * The language for an app page that speaks Czech and English: `?lang=`, then the cookie, else Czech —
 * the same default as the Quante pages and the website (owner 2026-12-16: the language is picked by
 * hand, never guessed from the country or the browser; quantecode.com/ opened in Czech while /qads
 * guessed English from the browser). German and Russian read these pages in English.
 */
export function pickLang({ query, cookie }: { query?: unknown; cookie?: unknown; acceptLanguage?: string | null }): QuanteLang {
  return asLang(query) ?? asLang(cookie) ?? 'cs'
}

/** All four languages (lib/site-lang.ts) for the app pages that are translated into all of them:
 *  /start, the shared Quante header on the tool pages, the consent bar and the announcement bar
 *  (2026-12-16). `?lang=` → cookie → Czech, exactly like the Quante pages (chooseLang). */
export function pickSiteLang({ query, cookie }: { query?: unknown; cookie?: unknown; acceptLanguage?: string | null }): SiteLang {
  if (isSiteLang(query)) return query
  if (isSiteLang(cookie)) return cookie
  return 'cs'
}

/** A four-language choice for a page that speaks only Czech and English (German, Russian → English). */
export const toQuanteLang = (l: SiteLang): QuanteLang => (l === 'cs' ? 'cs' : 'en')

/** The remembered language with German and Russian kept (null when none). */
export function siteLangFromCookie(cookie: string): SiteLang | null {
  const m = /(?:^|;\s*)q_lang=(cs|en|de|ru)(?:;|$)/.exec(cookie)
  return m ? (m[1] as SiteLang) : null
}

/** The cookie as a `document.cookie` assignment (client side). */
export function langCookieString(lang: QuanteLang, secure: boolean): string {
  return `${LANG_COOKIE}=${lang}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`
}

/** Fired on window when LangMemo writes the cookie, so chrome that reads it (consent bar, app
 *  announcement bar) follows without a reload. */
export const LANG_EVENT = 'q:lang'

/** App pages reached from the overview that speak the remembered language (and their chrome). */
export const TOOL_PATHS = ['/start', '/qads', '/qscan', '/qgent', '/founders', '/creator'] as const

export function isToolPath(pathname: string): boolean {
  return TOOL_PATHS.some((t) => pathname === t || pathname.startsWith(t + '/'))
}

/** The remembered language out of a Cookie header / document.cookie, or null. */
export function langFromCookie(cookie: string): QuanteLang | null {
  const m = /(?:^|;\s*)q_lang=(cs|en|de|ru)(?:;|$)/.exec(cookie)
  return m ? asLang(m[1]) : null
}
