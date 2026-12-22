// Routes served by the AssetraDigital website (app/(home), app/(site)), as opposed to the app. App-only
// chrome (e.g. the announcement banner) stays off these.
const EXACT = ['/'] as const
export const SITE_ROUTE_PREFIXES = ['/pricing', '/studio', '/ads', '/audit', '/edit', '/sandbox', '/agencies', '/custom', '/web-eshop', '/kapsa', '/el-sklad', '/docthink', '/agents', '/produkty', '/pro', '/quante', '/obchodni-podminky', '/ochrana-osobnich-udaju', '/vzorova-smlouva'] as const

export function isSiteRoute(pathname: string | null): boolean {
  if (!pathname) return false
  if ((EXACT as readonly string[]).includes(pathname)) return true
  return SITE_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))
}
