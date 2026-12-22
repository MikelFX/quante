// Which host serves what (docs/domain-cutover.md). One deployment answers on both hosts:
//   - the AssetraDigital website (route group app/(site), Czech) on SITE_ORIGIN,
//   - the Quante app on APP_ORIGIN — sign-in (Clerk), the Studio's store previews
//     (FRAME_ANCESTORS), the stores' QUANTE_API_URL and every payment webhook are bound to it.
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
  '/design',
  '/og',
  '/og/:path*',
] as const

/** The website's homepage and pricing (app/(home), owner 2026-12-22): English for everybody, one address, no variants. */
export const ENGLISH_SITE_PATHS = ['/', '/pricing'] as const

/**
 * The website pages shown in the visitor's language (app/(site)/(web)/l/[lang], owner 2026-12-16):
 * every SITE_PATHS page except the English homepage + pricing, the design reference and the share cards.
 */
export const WEB_LANG_PATHS = SITE_PATHS.filter((p) => p !== '/design' && !p.startsWith('/og') && !(ENGLISH_SITE_PATHS as readonly string[]).includes(p))

/**
 * Quante's product pages (app/(site)/(quante), Czech, no Clerk) live on the app host: quantecode.com/
 * is the Quante overview (next.config.ts rewrites it to /quante, and /quante there 308s to /), the
 * module pages are quantecode.com/quante/<modul>. assetradigital.agency sends them across
 * (owner 2026-11-04: quantecode.com is the domain of the Quante products only).
 */
export const QUANTE_PATHS = ['/quante', '/quante/:path*'] as const
/**
 * The former English Quante pages (2026-11-07 → 2026-12-16): quantecode.com/en, /en/<modul>,
 * /en/for-agencies. Since 2026-12-16 every page has one address for every language (lib/site-lang.ts);
 * these 301 to the same page with `?lang=en` (next.config.ts), so old links and search results land.
 */
export const LEGACY_EN_PATHS = ['/en', '/en/:path*'] as const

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

/** True for a Quante product page (QUANTE_PATHS). */
export function isQuantePath(pathname: string): boolean {
  return matches(QUANTE_PATHS, pathname)
}

/**
 * The language of a page that does not follow the visitor's choice, from its path alone: the website
 * and Plnolet are Czech, the app (its own English pages) English. Pages that follow the choice
 * (followsLang: the Quante pages) take it from `?lang=` / the cookie (lib/site-lang.ts) — proxy.ts
 * sends their Content-Language, LANG_SCRIPT their <html lang>; for them this answers the default.
 * The website's homepage and pricing are English (ENGLISH_SITE_PATHS).
 */
export function pageLang(pathname: string): 'cs' | 'en' {
  if (matches(ENGLISH_SITE_PATHS, pathname)) return 'en'
  return isSitePath(pathname) || isQuantePath(pathname) || matches(PLNOLET_PATHS, pathname) ? 'cs' : 'en'
}

/**
 * True for a page shown in the visitor's language (EN / CS / DE / RU, lib/site-lang.ts): the Quante
 * pages, quantecode.com/ included (the overview, rewritten from /quante), and the AssetraDigital
 * website pages (WEB_LANG_PATHS) on its own host.
 */
export function followsLang(pathname: string, host: 'site' | 'app' | 'shared'): boolean {
  if (pathname === '/') return host === 'app' // the website's own homepage is English for everybody (app/(home))
  // A file under a page's path (public/quante/hero/loop-cs.mp4) is not a page: rewriting it to
  // /l/<lang>/… answered the 404 page (the proxy runs on .mp4, only images skip it).
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return false
  return isQuantePath(pathname) || (host !== 'app' && matches(WEB_LANG_PATHS, pathname))
}

/** Pages rendered by app/(site) — the website and the Quante product pages. proxy.ts skips Clerk on
 *  these: no session lookup, no handshake. ('/' is the website's home, or on quantecode.com the
 *  Quante overview: both are app/(site) pages.) */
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
 * A link to a Quante product page from anywhere, written as its path in this repo:
 * quanteHref('/quante'), quanteHref('/quante#cenik'), quanteHref('/quante/qgent'). Production builds
 * point at the app host, where /quante is the root; previews and localhost keep the path as it is
 * (there '/' is the website's homepage).
 */
export function quanteHref(path: string): string {
  return crossHost ? APP_ORIGIN + path.replace(/^\/quante(?=$|[#?])/, '/') : path
}

/** Which surface a request host belongs to: the website, the app, or neither (previews, localhost). */
export function hostKind(host: string | null | undefined): 'site' | 'app' | 'shared' {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '')
  if (new RegExp(`^${SITE_HOST_PATTERN}$`).test(h)) return 'site'
  if (new RegExp(`^${APP_HOST_PATTERN}$`).test(h)) return 'app'
  return 'shared'
}
