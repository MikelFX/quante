// The picked language goes along to the other domain (owner 2026-12-16: the choice must hold between
// assetradigital.agency and quantecode.com). Each host keeps its own q_lang cookie, so a link that
// crosses from one to the other gets `?lang=<the language this page is in>`; there the proxy (or
// LangMemo on the tool pages) remembers it. Pure: no DOM.
import { isSiteLang } from './site-lang'

const OUR_HOSTS = /^(?:www\.)?(?:assetradigital\.agency|quantecode\.com)$/

/** The address to open instead of `href`, or null to leave the click alone. */
export function carryLang(href: string, fromHost: string, lang: string): string | null {
  if (!isSiteLang(lang)) return null
  let u: URL
  try { u = new URL(href) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || !OUR_HOSTS.test(u.hostname)) return null
  if (u.hostname.replace(/^www\./, '') === fromHost.replace(/^www\./, '')) return null
  if (u.searchParams.has('lang')) return null
  if (u.pathname.startsWith('/api/')) return null
  u.searchParams.set('lang', lang)
  return u.toString()
}
