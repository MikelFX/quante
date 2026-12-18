// Founders' program (owner 2026-12-18, CLAUDE.md §13zza): the first stores built in Quante become its
// first real references. A merchant with a live store applies on /founders, the operator approves in
// Admin, and the approved stores show on the overview next to our own test stores, with a counter of
// the seats still free. Pure rules only (client-safe): no imports, tested in __tests__/founders.test.mjs.
//
// The counter is never typed: it is SEATS − the approved rows in founder_applications
// (supabase/migration-founders.sql). The perk is one number here — months of free hosting for the
// approved store (owner's pick on a card, 2026-12-18), given once on approval by lib/founders/perk.ts —
// and every word about it on the pages is built from it. 0 = no perk (the pages then promise only the
// reference).

export const FOUNDERS = {
  /** How many stores the program takes. */
  seats: 20,
  /** Months of free hosting for the approved store, given once (0 = none). Owner's pick, 2026-12-18. */
  perkMonths: 3,
} as const

/**
 * Calendar months after `fromMs` in UTC; a day the target month lacks becomes its last day
 * (31 Jan + 1 month = 28/29 Feb), never a spill into the month after.
 */
export function addMonths(fromMs: number, months: number): number {
  const d = new Date(fromMs)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + months
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds())
}

/**
 * Where a free period ends once the perk is added: `months` after whichever is later — now, or the
 * end the store already has (a trial or a paid period still running is never cut short).
 */
export function perkEnd(currentEndIso: string | null | undefined, nowMs: number, months: number): number {
  const cur = currentEndIso ? Date.parse(currentEndIso) : NaN
  return addMonths(Number.isFinite(cur) && cur > nowMs ? cur : nowMs, months)
}

export const FOUNDER_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const
export type FounderStatus = (typeof FOUNDER_STATUSES)[number]

/** Statuses that hold the user's one application (a new one is refused while one of these exists). */
export const OPEN_STATUSES: readonly FounderStatus[] = ['pending', 'approved']

export const LIMITS = { name: 60, text: 160, note: 600 } as const

export interface FounderSeats {
  seats: number
  taken: number
  left: number
  full: boolean
}

/** Seats from the number of approved rows; never below 0, never above the total. */
export function seatsFrom(approved: number, seats: number = FOUNDERS.seats): FounderSeats {
  const taken = Math.max(0, Math.min(seats, Math.floor(Number.isFinite(approved) ? approved : 0)))
  return { seats, taken, left: seats - taken, full: taken >= seats }
}

/** One line of text: markup, control characters and runs of white space out, cut at `max`. */
export function cleanLine(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  const s = v
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\u202a-\u202e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const at = cut.lastIndexOf(' ')
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:–-]+$/, '') + '…'
}

/** An https store address reduced to its origin, or null (no http, no credentials, no ports, no IPs). */
export function cleanStoreUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 300) return null
  let u: URL
  try { u = new URL(v.trim()) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  const host = u.hostname.toLowerCase()
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host)) return null
  return `https://${host}`
}

export interface Application {
  projectId: string
  text: string
  note: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The body of POST /api/founders. Consent to be shown as a reference is required. */
export function parseApplication(body: unknown): { ok: true; app: Application } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (typeof b.projectId !== 'string' || !UUID.test(b.projectId)) return { ok: false, error: 'pick_store' }
  if (b.consent !== true) return { ok: false, error: 'consent' }
  const text = cleanLine(b.text, LIMITS.text)
  if (text.length < 10) return { ok: false, error: 'text' }
  return { ok: true, app: { projectId: b.projectId.toLowerCase(), text, note: cleanLine(b.note, LIMITS.note) } }
}

/** The body of PATCH /api/admin/founders. */
export function parseDecision(body: unknown):
  | { ok: true; id: string; status: Exclude<FounderStatus, 'withdrawn'> | null; name?: string; text?: string; url?: string | null }
  | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (typeof b.id !== 'string' || !UUID.test(b.id)) return { ok: false, error: 'Bad id.' }
  const status = b.status === undefined ? null : b.status
  if (status !== null && status !== 'pending' && status !== 'approved' && status !== 'rejected') return { ok: false, error: 'Bad status.' }
  const out: { ok: true; id: string; status: Exclude<FounderStatus, 'withdrawn'> | null; name?: string; text?: string; url?: string | null } = { ok: true, id: b.id, status }
  if (b.name !== undefined) {
    const name = cleanLine(b.name, LIMITS.name)
    if (!name) return { ok: false, error: 'Name is empty.' }
    out.name = name
  }
  if (b.text !== undefined) {
    const text = cleanLine(b.text, LIMITS.text)
    if (!text) return { ok: false, error: 'Text is empty.' }
    out.text = text
  }
  if (b.url !== undefined) {
    const url = cleanStoreUrl(b.url)
    if (!url) return { ok: false, error: 'The address must be https://… of the store.' }
    out.url = url
  }
  return out
}

/** A founder store as the overview shows it. */
export interface PublicFounder {
  name: string
  text: string
  url: string
  since: string
}

/** A database row → what may be shown publicly, or null (not approved, no consent, bad address). */
export function publicFounder(row: unknown): PublicFounder | null {
  const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
  if (r.status !== 'approved' || r.consent_reference !== true) return null
  const url = cleanStoreUrl(r.store_url)
  const name = cleanLine(r.store_name, LIMITS.name)
  if (!url || !name) return null
  const since = typeof r.decided_at === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.decided_at) ? r.decided_at.slice(0, 10) : ''
  return { name, text: cleanLine(r.public_text, LIMITS.text), url, since }
}
