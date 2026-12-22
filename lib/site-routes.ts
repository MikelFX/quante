// Routes served by the AssetraDigital website (app/(site)), as opposed to the Quante app and the
// old Quante marketing pages. Quante-only chrome (e.g. the announcement banner) stays off these.
const EXACT = ['/'] as const
// '/quante' (every language, ?lang=) = the Quante pages: their header carries its own offer strip (PromoBar),
// so the app's banner would show the same offer twice.
export const SITE_ROUTE_PREFIXES = ['/design', '/pricing', '/custom', '/web-eshop', '/kapsa', '/el-sklad', '/docthink', '/agents', '/produkty', '/pro', '/quante', '/obchodni-podminky', '/ochrana-osobnich-udaju', '/vzorova-smlouva'] as const

export function isSiteRoute(pathname: string | null): boolean {
  if (!pathname) return false
  if ((EXACT as readonly string[]).includes(pathname)) return true
  return SITE_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))
}
