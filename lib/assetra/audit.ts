// „Bezplatný audit + ukázka“ — formerly a slide-in offer on assetradigital.agency and the Quante pages on
// quantecode.com (owner, 2026-12-01: „zašlete nám váš web nebo eShop a my vám obratem zašleme, jak by
// mohl vypadat lépe“). A visitor leaves the address of their web or e-shop and an e-mail; we store
// the request (table audit_requests, supabase/migration-audit-requests.sql), e-mail AssetraDigital,
// and the owner builds a sample in Quante and sends it back by hand.
//
// The floating panel was replaced on 2026-12-16 by the Qscan bar on the Quante pages (lib/quante/qscan-offer.ts)
// and nothing on the website; POST /api/audit + Admin → Free audits stay for the requests already stored.
// Pure rules: copy (cs/en), input validation, the notification e-mail.
// Tested in __tests__/audit-offer.test.mjs. The panel is app/(site)/_components/audit/AuditOffer.tsx,
// the endpoint app/api/audit/route.ts.

import { normalizeScanUrl } from '../qscan/net.ts'

export type AuditLang = 'cs' | 'en'

/** localStorage: 'closed' once the visitor closed the panel, 'sent' once they sent a request. */
export const AUDIT_SEEN_KEY = 'ad:audit-offer:v1'
/** Window event that opens the panel again from anywhere (a button, a link handler). */
export const AUDIT_OPEN_EVENT = 'ad:audit:open'
/** A link with this hash opens the panel even after it was closed — e.g. assetradigital.agency/#audit in an e-mail. */
export const AUDIT_HASH = '#audit'
/** How long after arrival the panel glides in (and only once the page is idle). */
export const AUDIT_DELAY_MS = 2600
/** Humans need a moment to type an address and an e-mail; bots submit instantly. */
export const AUDIT_MIN_FILL_MS = 2000
/** Bumped whenever the consent sentence changes; stored with every request. */
export const AUDIT_CONSENT_VERSION = 'audit-2026-12-01'

/**
 * Where the panel never appears on its own: the legal pages (people read those, the panel would sit
 * on top of the text) and the sample contract. The `#audit` link still opens it there.
 */
const QUIET = [
  '/ochrana-osobnich-udaju',
  '/obchodni-podminky',
  '/vzorova-smlouva',
  '/design',
]

export function auditAutoOpen(pathname: string): boolean {
  const p = (pathname || '/').replace(/\/+$/, '') || '/'
  return !QUIET.some((q) => p === q || p.startsWith(q + '/'))
}

/** The panel's language from the page path: the English Quante pages (/en…) are English, the rest Czech. */
export function auditLang(pathname: string): AuditLang {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'cs'
}

export const AUDIT_COPY = {
  cs: {
    region: 'Bezplatný audit webu',
    kicker: 'Audit zdarma',
    title: 'Jak by mohl váš web vypadat lépe?',
    lead: 'Zašlete nám svůj web nebo e-shop a my vám obratem pošleme, jak by mohl vypadat lépe.',
    steps: ['Pošlete adresu', 'Projdeme a navrhneme', 'Ukázka v e-mailu'],
    url: 'Adresa webu nebo e-shopu',
    urlPh: 'vas-eshop.cz',
    email: 'Kam poslat ukázku',
    emailPh: 'vas@email.cz',
    consent: 'Web je můj nebo za něj mohu jednat. Souhlasím, že adresu webu a e-mail použijete k přípravě auditu a ukázky a ozvete se mi s ní.',
    privacy: 'Ochrana osobních údajů',
    send: 'Chci ukázku zdarma',
    sending: 'Odesílám…',
    free: 'Zdarma a nezávazně. Žádný spam.',
    doneTitle: 'Máme to.',
    done: (email: string) => `Web projdeme a ukázku pošleme na ${email}.`,
    close: 'Zavřít',
    fold: 'Skrýt do lišty',
    teaser: 'Audit webu zdarma',
    teaserSub: 'Pošleme ukázku, jak by mohl vypadat lépe',
    open: 'Otevřít nabídku auditu',
    errUrl: 'Napište prosím celou adresu webu, třeba vas-eshop.cz.',
    errEmail: 'Zkontrolujte prosím e-mail, ať máme kam ukázku poslat.',
    errConsent: 'Potvrďte prosím souhlas, jinak web nemůžeme projít.',
    errFail: 'Odeslání se nepovedlo. Zkuste to prosím za chvíli znovu.',
    errMany: 'Žádostí je teď moc najednou. Zkuste to prosím později.',
  },
  en: {
    region: 'Free website audit',
    kicker: 'Free audit',
    title: 'How could your site look better?',
    lead: 'Send us your website or online store and we will promptly send you back how it could look better.',
    steps: ['Send the address', 'We review and redesign', 'Sample in your inbox'],
    url: 'Website or store address',
    urlPh: 'your-store.com',
    email: 'Where to send the sample',
    emailPh: 'you@email.com',
    consent: 'The site is mine or I may act for it. I agree that you use the address and my e-mail to prepare the audit and sample and to get back to me.',
    privacy: 'Privacy',
    send: 'Get my free sample',
    sending: 'Sending…',
    free: 'Free, no strings attached. No spam.',
    doneTitle: 'Got it.',
    done: (email: string) => `We will review the site and send the sample to ${email}.`,
    close: 'Close',
    fold: 'Minimise',
    teaser: 'Free website audit',
    teaserSub: 'We send a sample of how it could look better',
    open: 'Open the audit offer',
    errUrl: 'Please type the full address of the site, e.g. your-store.com.',
    errEmail: 'Please check the e-mail so we know where to send the sample.',
    errConsent: 'Please tick the consent, otherwise we cannot review the site.',
    errFail: 'Sending failed. Please try again in a moment.',
    errMany: 'Too many requests right now. Please try again later.',
  },
} as const

export interface AuditInput {
  url: string
  email: string
  lang: AuditLang
  page: string
}

export type AuditCheck =
  | { ok: true; spam: false; audit: AuditInput }
  | { ok: true; spam: true }
  | { ok: false; field: 'url' | 'email' | 'consent'; error: string }

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/

const line = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** What the visitor typed → a clean public http(s) address (no IPs, internal names, odd ports), or null. */
export function auditUrl(input: unknown): string | null {
  const raw = line(input, 500)
  if (!raw || /\s/.test(raw)) return null
  const u = normalizeScanUrl(raw)
  if (!u) return null
  // A site address, not someone's tracking link: drop query and hash, keep the path (a store's
  // category page is a fair thing to send).
  u.search = ''
  u.hash = ''
  const s = u.toString()
  return s.length <= 300 ? s : null
}

export function checkAudit(body: unknown): AuditCheck {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const lang: AuditLang = b.lang === 'en' ? 'en' : 'cs'
  const t = AUDIT_COPY[lang]

  // Honeypot filled or sent faster than a person can type: pretend success, store nothing.
  const ms = typeof b.ms === 'number' ? b.ms : Number(b.ms)
  if ((typeof b.company === 'string' && b.company.trim() !== '') || !Number.isFinite(ms) || ms < AUDIT_MIN_FILL_MS) {
    return { ok: true, spam: true }
  }

  const url = auditUrl(b.url)
  if (!url) return { ok: false, field: 'url', error: t.errUrl }
  const email = line(b.email, 254).toLowerCase()
  if (!EMAIL_RE.test(email)) return { ok: false, field: 'email', error: t.errEmail }
  if (b.consent !== true) return { ok: false, field: 'consent', error: t.errConsent }

  const pageRaw = line(b.page, 200)
  const page = pageRaw.startsWith('/') && !pageRaw.startsWith('//') ? pageRaw : '/'
  return { ok: true, spam: false, audit: { url, email, lang, page } }
}

const esc = (s: string) =>
  s.replace(/[&<>"'`]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[ch] ?? ch)

/** Host of a normalised audit URL, for subjects and labels. */
export function auditHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function auditSubject(a: AuditInput) {
  return `Audit zdarma: ${auditHost(a.url)} · ${a.email}`.slice(0, 200)
}

/**
 * The notification for AssetraDigital. Every value is HTML-escaped; the site's address is shown as
 * text and linked only as the plain normalised URL (http/https, checked by auditUrl). `scanHref` is
 * the Qscan link that starts building the sample in Quante.
 */
export function auditEmailHtml(
  a: AuditInput,
  meta: { id: string | null; stored: boolean; at: Date; host: string; scanHref: string },
) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:10px 14px;font-size:12px;color:#5a615d;border-bottom:1px solid #e4e7e4;vertical-align:top;white-space:nowrap">${k}</td>` +
    `<td style="padding:10px 14px;font-size:14px;color:#0b0d0c;border-bottom:1px solid #e4e7e4;word-break:break-all">${v || '<span style="color:#a7aca9">—</span>'}</td></tr>`
  const when = meta.at.toLocaleString('cs-CZ', { timeZone: 'Europe/Prague' })
  const site = esc(a.url)
  return `<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:24px 16px">
  <p style="margin:0 0 4px;font:600 11px/1 monospace;letter-spacing:.14em;text-transform:uppercase;color:#a3127e">Assetra Digital · audit zdarma</p>
  <h2 style="margin:0 0 6px;font-size:22px;color:#0b0d0c">Nová žádost o audit a ukázku</h2>
  <p style="margin:0 0 18px;font-size:14px;color:#3d4440">Návštěvník chce vidět, jak by jeho web mohl vypadat lépe. Odpovědí na tento e-mail píšete přímo jemu.</p>
  <table style="width:100%;border-collapse:collapse;background:#eef0ee;border-radius:12px;overflow:hidden">
    ${row('Web', `<a href="${site}" style="color:#0b0d0c">${site}</a>`)}
    ${row('E-mail', esc(a.email))}
    ${row('Jazyk', a.lang === 'en' ? 'angličtina' : 'čeština')}
    ${row('Odesláno z', esc(meta.host + a.page))}
  </table>
  <p style="margin:18px 0 0"><a href="${esc(meta.scanHref)}" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#0b0d0c;color:#fff;font-size:14px;font-weight:600;text-decoration:none">Načíst web v Qscan a postavit ukázku</a></p>
  <p style="margin:16px 0 0;font-size:12px;color:#5a615d">${esc(when)}${meta.id ? ` · ID ${esc(meta.id)}` : ''}${meta.stored ? '' : ' · <b style="color:#b45309">neuloženo v databázi (tabulka audit_requests chybí nebo selhala), tento e-mail je jediná kopie</b>'}</p>
</div>`
}

/** Statuses the owner moves a request through in Admin. */
export const AUDIT_STATUSES = ['new', 'building', 'sent', 'declined', 'spam'] as const
export type AuditStatus = (typeof AUDIT_STATUSES)[number]

/** Admin PATCH body → a safe update, or an error. The sample link must be a plain https URL. */
export function parseAuditUpdate(body: unknown):
  | { ok: true; id: string; update: { status?: AuditStatus; sample_url?: string | null; note?: string; sent_at?: string | null } }
  | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const id = typeof b.id === 'string' && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : null
  if (!id) return { ok: false, error: 'Missing id.' }
  const update: { status?: AuditStatus; sample_url?: string | null; note?: string; sent_at?: string | null } = {}
  if (b.status !== undefined) {
    if (!(AUDIT_STATUSES as readonly string[]).includes(b.status as string)) return { ok: false, error: 'Unknown status.' }
    update.status = b.status as AuditStatus
    update.sent_at = b.status === 'sent' ? new Date().toISOString() : undefined
    if (update.sent_at === undefined) delete update.sent_at
  }
  if (b.sampleUrl !== undefined) {
    if (b.sampleUrl === null || b.sampleUrl === '') update.sample_url = null
    else {
      const s = line(b.sampleUrl, 500)
      let u: URL | null = null
      try { u = new URL(s) } catch { u = null }
      if (!u || u.protocol !== 'https:') return { ok: false, error: 'The sample link must be an https:// address.' }
      update.sample_url = u.toString()
    }
  }
  if (b.note !== undefined) update.note = typeof b.note === 'string' ? b.note.replace(/\r\n?/g, '\n').slice(0, 2000) : ''
  if (Object.keys(update).length === 0) return { ok: false, error: 'Nothing to change.' }
  return { ok: true, id, update }
}
