// Free website check on assetradigital.agency („Jak je na tom váš web?“, owner 2026-12-21): the
// visitor types an address and gets, in seconds, what anyone can see from outside — the phone
// speed score from Google (PageSpeed Insights, lib/qgent/swarm/pagespeed.ts) and five facts read
// from the home page's HTML. A link `/custom?web=<address>#audit` opens the Czech page with the check
// running, so a written offer to a business with an outdated website can carry its own result.
//
// Pure, no imports (the tests load it directly). Only facts that can be read from the page — never
// a judgement of the business, nothing rude, no model.

export type AuditCheckId = 'https' | 'viewport' | 'title' | 'description' | 'year'

export interface AuditCheck {
  id: AuditCheckId
  ok: boolean
  /** The year found on the page (only for `year`). */
  year?: number
}

/** A copyright line older than this many years reads as „nobody updates this site“. */
export const STALE_YEARS = 2

const strip = (s: string) => s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')

function metaContent(html: string, name: string): string | null {
  const re = new RegExp(`<meta\\b[^>]*\\bname\\s*=\\s*["']?${name}["']?[^>]*>`, 'i')
  const tag = html.match(re)?.[0]
  if (!tag) return null
  const c = tag.match(/\bcontent\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i)
  return c ? (c[2] ?? c[3] ?? c[4] ?? '').trim() : ''
}

/**
 * The newest year printed next to ©, „Copyright“ or „(c)“ in the page text, or null. Ranges
 * („2009–2016“) count by their last year.
 */
export function copyrightYear(html: string, now: number): number | null {
  const text = strip(html).replace(/<[^>]+>/g, ' ').replace(/&copy;|&#169;|&#xa9;/gi, '©').replace(/\s+/g, ' ')
  let best: number | null = null
  const re = /(?:©|\(c\)|copyright)\s*(?:[^\d]{0,40}?)((?:19|20)\d\d)(?:\s*[-–—/]\s*((?:19|20)\d\d))?/gi
  for (const m of text.matchAll(re)) {
    const y = Number(m[2] ?? m[1])
    if (y >= 1995 && y <= now + 1 && (best === null || y > best)) best = y
  }
  return best
}

/** The five page facts. `finalUrl` is where the page was served from (after redirects). */
export function pageChecks(html: string, finalUrl: string, now: number): AuditCheck[] {
  const head = strip(html)
  const viewport = metaContent(head, 'viewport')
  const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() ?? ''
  const description = metaContent(head, 'description') ?? ''
  const year = copyrightYear(html, now)
  const out: AuditCheck[] = [
    { id: 'https', ok: /^https:/i.test(finalUrl) },
    { id: 'viewport', ok: !!viewport && /width\s*=\s*device-width/i.test(viewport) },
    { id: 'title', ok: title.length >= 3 },
    { id: 'description', ok: description.length >= 30 },
  ]
  if (year !== null) out.push({ id: 'year', ok: now - year <= STALE_YEARS, year })
  return out
}

/** The address as the visitor sees it: host + path, no scheme, no trailing slash. */
export function displayAddress(url: string): string {
  try {
    const u = new URL(url)
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')
    return u.hostname.replace(/^www\./, '') + path
  } catch {
    return url
  }
}

/** The shareable link that opens the homepage with the check running for `address`. */
export function auditLink(origin: string, address: string): string {
  return `${origin.replace(/\/$/, '')}/custom?web=${encodeURIComponent(displayAddress(address))}#audit`
}
