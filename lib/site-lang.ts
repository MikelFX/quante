// The language of the public pages (owner 2026-12-16: „stránka /en se úplně zruší a udělá se
// klasický výběr ruční jazyků… z angličtiny, češtiny, němčiny a ruštiny… na všech stránkách“).
//
// One address for every language. The visitor picks the language by hand in the bar (no guessing by
// country); the choice is the first-party cookie `q_lang` (1 year, a preference they asked for, no
// consent needed, named in the cookie policy). proxy.ts reads `?lang=` (first) or the cookie and
// rewrites the page to its pre-rendered variant under LANG_PREFIX, so every language stays a static
// page. A first visit without either is Czech, as before.
//
// `?lang=xx` is also the address search engines and shared links use for one language (hreflang,
// sitemaps): the page there is the same, and the cookie is set from it.
// Pure: no I/O, no imports (next.config.ts, proxy.ts, the root layout's script and the tests read it).

export const SITE_LANGS = ['cs', 'en', 'de', 'ru'] as const
export type SiteLang = (typeof SITE_LANGS)[number]

/** The language of a first visit with no cookie and no `?lang=`. */
export const DEFAULT_LANG: SiteLang = 'cs'

/** The cookie that remembers the choice (shared with the app pages, lib/quante-lang.ts). */
export const LANG_COOKIE = 'q_lang'
/** A year: the choice stays until the visitor switches. */
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Internal prefix of the pre-rendered language variants: /l/<lang>/<path>. Never a public address
 *  (proxy.ts sends a direct request to the real one). */
export const LANG_PREFIX = '/l'

/** The switcher's order and words: each language named in itself. */
export const LANG_NAMES: Record<SiteLang, { short: string; label: string }> = {
  cs: { short: 'CS', label: 'Čeština' },
  en: { short: 'EN', label: 'English' },
  de: { short: 'DE', label: 'Deutsch' },
  ru: { short: 'RU', label: 'Русский' },
}

/** Open Graph locales. */
export const OG_LOCALE: Record<SiteLang, string> = { cs: 'cs_CZ', en: 'en_US', de: 'de_DE', ru: 'ru_RU' }

/** Number and date formatting per language. */
export const NUMBER_LOCALE: Record<SiteLang, string> = { cs: 'cs-CZ', en: 'en-GB', de: 'de-DE', ru: 'ru-RU' }

export const isSiteLang = (v: unknown): v is SiteLang => typeof v === 'string' && (SITE_LANGS as readonly string[]).includes(v)

export const asSiteLang = (v: unknown): SiteLang | null => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return isSiteLang(s) ? s : null
}

/** The remembered language out of a Cookie header / document.cookie, or null. */
export function siteLangFromCookie(cookie: string | null | undefined): SiteLang | null {
  const m = /(?:^|;\s*)q_lang=([a-z]{2})(?:;|$)/.exec(cookie ?? '')
  return m ? asSiteLang(m[1]) : null
}

/** The page's language: `?lang=` first, then the cookie, else Czech. */
export function chooseLang(query: unknown, cookie: unknown): SiteLang {
  return asSiteLang(query) ?? asSiteLang(cookie) ?? DEFAULT_LANG
}

/** The cookie as a `document.cookie` assignment (client side). */
export function siteLangCookieString(lang: SiteLang, secure: boolean): string {
  return `${LANG_COOKIE}=${lang}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`
}

/**
 * The address of one language of a page, for hreflang, sitemaps and shared links: Czech is the plain
 * address, the others carry `?lang=`. A hash stays at the end.
 */
export function langUrl(path: string, lang: SiteLang): string {
  if (lang === DEFAULT_LANG) return path
  const hashAt = path.indexOf('#')
  const base = hashAt < 0 ? path : path.slice(0, hashAt)
  const hash = hashAt < 0 ? '' : path.slice(hashAt)
  return `${base}${base.includes('?') ? '&' : '?'}lang=${lang}${hash}`
}

/** hreflang alternates of a page: every language + x-default (Czech, the plain address). */
export function langAlternates(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const l of SITE_LANGS) out[l] = langUrl(path, l)
  out['x-default'] = path
  return out
}

/**
 * The internal path of a page's language variant (proxy.ts): '/quante/qads' + 'de' → '/l/de/quante/qads'.
 */
export const variantPath = (path: string, lang: SiteLang) => `${LANG_PREFIX}/${lang}${path === '/' ? '' : path}`

/** The public address behind an internal variant path, or null when it is not one. */
export function fromVariantPath(path: string): { lang: SiteLang; path: string } | null {
  const m = /^\/l\/([a-z]{2})(\/.*)?$/.exec(path)
  const lang = m ? asSiteLang(m[1]) : null
  return lang ? { lang, path: m![2] || '/' } : null
}

/** Russian plural: 1 кредит, 2 кредита, 5 кредитов (11–14 → many). */
export function ruPlural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many
}
/** „12 кредитов“, „2 кредита“. */
export const ruCredits = (n: number) => `${n} ${ruPlural(n, 'кредит', 'кредита', 'кредитов')}`
