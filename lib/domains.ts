// Which host serves what (docs/domain-cutover.md). One deployment answers on both hosts:
//   - the AssetraDigital website on SITE_ORIGIN: the English pages of app/(home) (home, pricing, the
//     tools, For agencies) and app/(site)/(web) in four languages,
//   - the app on APP_ORIGIN — sign-in (Clerk), the Studio's store previews
//     (FRAME_ANCESTORS), the stores' QUANTE_API_URL and every payment webhook are bound to it.
// The public product pages moved from APP_ORIGIN to SITE_ORIGIN on 2026-12-22 (MOVED_PAGES).
// next.config.ts sends each host's foreign paths to the other host (301). /api/* answers on both
// hosts and is never redirected: the website calls /api/leads and /api/qgent/public relatively.
// Plain data, no imports: next.config.ts and the tests read this file too.

export const SITE_ORIGIN = 'https://assetradigital.agency'
export const APP_ORIGIN = 'https://quantecode.com'

/** Host patterns for next.config.ts `has: [{ type: 'host' }]` (Next anchors them with ^…$). */
export const SITE_HOST_PATTERN = '(?:www\\.)?assetradigital\\.agency'
export const APP_HOST_PATTERN = '(?:www\\.)?quantecode\\.com'

/** Website paths: on the app host they redirect to SITE_ORIGIN. */
export const SITE_PATHS = [
  '/',
  '/pricing',
  // the tools and the Agency plan (app/(home), owner 2026-12-22: everything under this domain)
  '/studio',
  '/ads',
  '/audit',
  '/edit',
  '/sandbox',
  '/agencies',
  // custom AI work: the homepage until 2026-12-22, in four languages
  '/custom',
  '/web-eshop',
  '/kapsa',
  '/el-sklad',
  '/el-sklad/:path*',
  '/docthink',
  '/produkty',
  '/produkty/:path*',
  '/agents',
  // personal pages for businesses we write to (content/assetra/pro.ts): noindex, linked from no menu
  '/pro/:path*',
  '/obchodni-podminky',
  '/ochrana-osobnich-udaju',
  '/vzorova-smlouva',
] as const

/** The English-only pages of app/(home). */
// The cream pages were English for everybody (2026-12-22). Since 2026-12-23 (owner, on a card: „Česky, ostatní přepínačem“) they speak
// the visitor's language like the rest of the website (Czech first, ?lang= / q_lang): the homepage and
// the tool pages first, /pricing once the price lists were merged. None is left; a page that must stay
// English goes here.
export const ENGLISH_SITE_PATHS: readonly string[] = []

/**
 * The website pages shown in the visitor's language (app/(site)/(web)/l/[lang], owner 2026-12-16):
 * every SITE_PATHS page except the English ones.
 */
export const WEB_LANG_PATHS = SITE_PATHS.filter((p) => !(ENGLISH_SITE_PATHS as readonly string[]).includes(p))

/** Of those, the cream pages of app/(home)/l/[lang] (content/home-i18n); the rest live in app/(site)/(web)/l/[lang]. */
export const HOME_LANG_PATHS = ['/', '/pricing', '/studio', '/ads', '/audit', '/edit', '/sandbox', '/agencies'] as const

/**
 * Quante's product pages, on the app host until 2026-12-22 (app/(site)/(quante)). Since then the
 * public web is one: every address of theirs moves for good (301, next.config.ts movedPages) to the
 * page that tells the same thing on SITE_ORIGIN.
 */
export const QUANTE_PATHS = ['/quante', '/quante/:path*'] as const
export const MOVED_PAGES: Readonly<Record<string, string>> = {
  '/quante': '/',
  '/quante/generate': '/studio',
  '/quante/qscan': '/studio#import',
  '/quante/qads': '/ads',
  '/quante/qgent': '/audit',
  '/quante/qdit': '/edit',
  '/quante/qails': '/',
  '/quante/pro-agentury': '/agencies',
}
/** Sections of the former overview that have a page or a section of their own now. */
const MOVED_SECTIONS: Readonly<Record<string, string>> = { '#cenik': '/pricing', '#obchody': '/#stores', '#zakladatele': '/studio#founders' }

/** The new address of a former Quante page (its language and other parameters fall away), or null. */
export function movedTo(path: string): string | null {
  const m = /^([^?#]*)(?:\?[^#]*)?(#.*)?$/.exec(path)
  const to = m && MOVED_PAGES[m[1].replace(/(.)\/+$/, '$1')]
  if (!m || !to) return null
  return (m[1] === '/quante' && m[2] && MOVED_SECTIONS[m[2]]) || to
}

/** The former English Quante pages (2026-11-07 → 2026-12-16): /en, /en/<modul>, /en/for-agencies. */
export const LEGACY_EN_PATHS = ['/en', '/en/:path*'] as const

/**
 * Every retired public address → its path on the website, one hop from either host (next.config.ts):
 * the former Quante pages, their English twins, the Markdown of both, the marketing pages from before
 * the website and the addresses people guess. Exact paths only: /quante/… and /en/… also hold assets,
 * and nothing here may ever catch /api/*, /.well-known/* or /qbox/mcp.
 */
export const OLD_ADDRESSES: Readonly<Record<string, string>> = (() => {
  const md = (to: string) => (to.startsWith('/#') || to === '/' ? '/index.md' : `${to.replace(/#.*$/, '')}.md`)
  const out: Record<string, string> = {}
  for (const [from, to] of Object.entries(MOVED_PAGES)) {
    const en = from === '/quante/pro-agentury' ? '/en/for-agencies' : from.replace(/^\/quante/, '/en')
    out[from] = out[en] = to
    out[`${from}.md`] = out[`${en}.md`] = md(to)
  }
  // the products that are tools now, and what is not public any more (2026-12-22)
  const produkty: Record<string, string> = { quantecode: '/studio', qgent: '/audit', qads: '/ads', qails: '/produkty' }
  for (const [slug, to] of Object.entries(produkty)) {
    out[`/produkty/${slug}`] = to
    out[`/produkty/${slug}.md`] = md(to)
  }
  // share cards are files now (public/home); old posts still ask for the drawn ones
  for (const card of ['/og', '/og/quante', '/og/qgent', '/og/qgent/en']) out[card] = '/home/og.jpg'
  return { ...out, '/design': '/', '/showcase': '/#stores', '/about': '/', '/contact': '/custom#kontakt', '/agenti': '/agents', '/api': '/agents' }
})()

/**
 * Plnolet, age verification for e-shops (owner 2026-11-25, lib/plnolet): its page, the merchant
 * account and the shopper's verification window. On the app host (passkeys are bound to it), Czech.
 */
export const PLNOLET_PATHS = ['/plnolet', '/plnolet/:path*'] as const

/** App paths: on the website host they redirect to APP_ORIGIN, so Clerk only ever runs on one host. */
export const APP_PATHS = [
  '/dashboard/:path*',
  '/new/:path*',
  '/project/:path*',
  '/billing/:path*',
  '/settings/:path*',
  '/admin/:path*',
  '/marketplace/:path*',
  '/login/:path*',
  '/signup/:path*',
  '/qads/:path*',
  '/creator/:path*',
  '/qscan/:path*',
  '/qgent/:path*',
  '/qbox/:path*',
  '/agent-shops',
  '/founders',
  '/start/:path*',
  '/changelog/:path*',
  '/terms',
  '/privacy',
  '/cookies',
  '/refund',
  '/invoice/:path*',
  '/supplier-order/:path*',
  '/preview/:path*',
  ...PLNOLET_PATHS,
] as const

const matches = (paths: readonly string[], pathname: string) =>
  paths.some((p) => (p.endsWith('/:path*') ? pathname.startsWith(p.slice(0, -'/:path*'.length) + '/') : pathname === p))

/** True for a website page (SITE_PATHS). */
export function isSitePath(pathname: string): boolean {
  return matches(SITE_PATHS, pathname)
}

/** True for a former Quante product page (QUANTE_PATHS). */
export function isQuantePath(pathname: string): boolean {
  return matches(QUANTE_PATHS, pathname)
}

/**
 * The language of a page that does not follow the visitor's choice, from its path alone: the website
 * and Plnolet are Czech, the app (its own English pages) English. Pages that follow the choice
 * (followsLang: the website's WEB_LANG_PATHS) take it from `?lang=` / the cookie (lib/site-lang.ts) — proxy.ts
 * sends their Content-Language, LANG_SCRIPT their <html lang>; for them this answers the default.
 * A website page listed in ENGLISH_SITE_PATHS is English (none today).
 */
export function pageLang(pathname: string): 'cs' | 'en' {
  if (matches(ENGLISH_SITE_PATHS, pathname)) return 'en'
  return isSitePath(pathname) || isQuantePath(pathname) || matches(PLNOLET_PATHS, pathname) ? 'cs' : 'en'
}

/**
 * True for a page shown in the visitor's language (EN / CS / DE / RU, lib/site-lang.ts): the
 * AssetraDigital website pages of app/(site)/(web) (WEB_LANG_PATHS), on its own host.
 */
export function followsLang(pathname: string, host: 'site' | 'app' | 'shared'): boolean {
  // A file under a page's path (public/…/clip.mp4) is not a page: rewriting it to /l/<lang>/… answered
  // the 404 page (the proxy runs on .mp4, only images skip it).
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return false
  return host !== 'app' && matches(WEB_LANG_PATHS, pathname)
}

/** Pages of the website, app/(home) and app/(site). proxy.ts skips Clerk on these: no session lookup,
 *  no handshake. */
export function isClerkFreePage(pathname: string): boolean {
  return isSitePath(pathname) || isQuantePath(pathname)
}

/**
 * Production builds link across hosts with absolute URLs (no redirect hop, no cross-origin
 * prefetch). Previews and local dev serve both surfaces on one host, so links stay relative there —
 * and if the Vercel variable were ever missing, a relative link still lands through the redirect.
 */
const crossHost = process.env.NEXT_PUBLIC_VERCEL_ENV === 'production'

/** A link from an app page to the website, e.g. siteHref('/web-eshop#kontakt'). */
export function siteHref(path: string): string {
  return crossHost ? SITE_ORIGIN + path : path
}

/** A link from the website into the app, e.g. appHref('/dashboard'). */
export function appHref(path: string): string {
  return crossHost ? APP_ORIGIN + path : path
}

/**
 * A link to what used to be a Quante page, written as its former path: quanteHref('/quante#cenik') is
 * the pricing, quanteHref('/quante/qgent') the page of Audit. New code links the new path (siteHref).
 */
export function quanteHref(path: string): string {
  return siteHref(movedTo(path) ?? '/')
}

/** Which surface a request host belongs to: the website, the app, or neither (previews, localhost). */
export function hostKind(host: string | null | undefined): 'site' | 'app' | 'shared' {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '')
  if (new RegExp(`^${SITE_HOST_PATTERN}$`).test(h)) return 'site'
  if (new RegExp(`^${APP_HOST_PATTERN}$`).test(h)) return 'app'
  return 'shared'
}
