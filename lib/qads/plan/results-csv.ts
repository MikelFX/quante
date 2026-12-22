// Reading an ad network's report export (CSV) for Plan results (./results.ts). Until the networks'
// APIs can be connected for our users (Meta needs business verification), the owner exports a
// report from Meta Ads Manager, TikTok Ads Manager, Sklik or Google Ads and drops it in. Pure and
// client-safe: the browser parses the file, the owner checks the matches, and only the matched
// numbers go to the server (which checks every ref again).
//
// A row belongs to one of our ads when any of its cells carries the ad's ref (the utm_id of its
// link, "1a2b3c4d-5e6f7a8b"): reports that list the link or its URL parameters match by themselves.
// Other rows the owner assigns by hand (assignRef). Numbers are read in Czech and English notation
// ("1 234,56 Kč", "1,234.56"). Nothing is guessed: a column that isn't found stays 0 and says so.

import type { StatSource } from './results.ts'

const REF_RE = /\b([0-9a-f]{8}-[0-9a-f]{8})\b/i
export const MAX_CSV_BYTES = 5_000_000
export const MAX_CSV_ROWS = 5000

// Header words per column, lower case, without accents. The first column that matches wins.
const COLUMNS = {
  name: ['ad name', 'nazev reklamy', 'reklama', 'inzerat', 'nazev inzeratu', 'ad', 'creative name', 'nazev'],
  impressions: ['impressions', 'impr.', 'zobrazeni', 'imprese'],
  clicks: ['link clicks', 'clicks (destination)', 'clicks (all)', 'clicks', 'kliknuti na odkaz', 'kliknuti', 'prokliky', 'pocet prokliku'],
  spend: ['amount spent', 'cost', 'spend', 'celkove utraceno', 'utraceno', 'utracena castka', 'cena', 'celkova cena', 'naklady', 'castka'],
  currency: ['currency', 'mena'],
  url: ['website url', 'url parameters', 'final url', 'destination url', 'cilova adresa', 'url', 'odkaz', 'link'],
} as const
export type CsvColumn = keyof typeof COLUMNS

export interface CsvRow {
  /** The row's ad name (for the owner to recognise it). */
  name: string
  /** Our ad ref found in the row, if any. */
  ref: string | null
  impressions: number
  clicks: number
  spendCents: number
  currency: string
}

export interface ParsedReport {
  source: StatSource
  /** Which of our columns were found (header text as in the file). */
  found: Partial<Record<CsvColumn, string>>
  rows: CsvRow[]
  /** Rows dropped as totals or empty. */
  skipped: number
  error: string | null
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Split CSV text into rows of cells: quotes, doubled quotes, newlines inside quotes; , ; or tab. */
export function splitCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  // The separator from the first lines (a report may carry a title line above the header).
  const firstLine = src.split(/\r?\n/, 6).join('\n')
  const counts = { ',': 0, ';': 0, '\t': 0 } as Record<string, number>
  let inQ = false
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ
    else if (!inQ && ch in counts) counts[ch]++
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  const sep = n > 0 ? best : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  inQ = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQ) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++ } else inQ = false
      } else cell += ch
    } else if (ch === '"') inQ = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
      if (rows.length > MAX_CSV_ROWS) break
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

/** A number as people write it: "1 234,56", "1,234.56", "1.234,56 Kč", "12%", "-" → 0. */
export function parseNumber(raw: string | undefined): number {
  if (!raw) return 0
  let s = raw.replace(/[\s\u00a0\u202f]/g, '').replace(/[^0-9,.-]/g, '')
  if (!s || s === '-') return 0
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // The later one is the decimal mark.
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    // "1,234" (thousands) vs "12,5" (decimal): three digits after a single comma = thousands.
    const parts = s.split(',')
    s = parts.length === 2 && parts[1].length !== 3 ? parts.join('.') : parts.join('')
  } else if (lastDot > -1 && s.split('.').length > 2) {
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Which network made the report, from its header words (the owner can change it). */
export function guessSource(headers: string[]): StatSource {
  const h = headers.map(fold).join('|')
  if (/amount spent|link clicks|reporting starts|results type/.test(h)) return 'meta'
  if (/clicks \(destination\)|tiktok|ad group name/.test(h)) return 'tiktok'
  if (/inzerat|prokliky|sklik|zobrazeni/.test(h)) return 'sklik'
  if (/impr\.|cost \/ conv|final url|google/.test(h)) return 'google'
  return 'other'
}

function findColumns(headers: string[]): Partial<Record<CsvColumn, number>> {
  const folded = headers.map(fold)
  const out: Partial<Record<CsvColumn, number>> = {}
  const used = new Set<number>()
  for (const col of Object.keys(COLUMNS) as CsvColumn[]) {
    for (const word of COLUMNS[col]) {
      // Exact header first, then a header that starts with the word ("amount spent (czk)").
      let i = folded.findIndex((h, k) => !used.has(k) && h === word)
      if (i < 0) i = folded.findIndex((h, k) => !used.has(k) && (h.startsWith(word + ' ') || h.startsWith(word + '(')))
      if (i >= 0) { out[col] = i; used.add(i); break }
    }
  }
  return out
}

/** "Amount spent (CZK)" → CZK. */
function currencyFromHeader(header: string | undefined): string | null {
  const m = /\(([A-Z]{3})\)/.exec(header ?? '')
  return m ? m[1] : null
}

const TOTAL_ROW = /^(total|totals|celkem|soucet|results from|vysledky z)/

/** The report → rows of numbers per ad, with our ref when a cell carries one. */
export function parseReport(text: string, fallbackCurrency: string): ParsedReport {
  if (text.length > MAX_CSV_BYTES) return { source: 'other', found: {}, rows: [], skipped: 0, error: 'The file is too large (5 MB at most).' }
  const table = splitCsv(text)
  // The header is the first row that names impressions, clicks or spend (Sklik puts a title above it).
  const headIdx = table.findIndex((r) => {
    const c = findColumns(r)
    return c.impressions !== undefined || c.clicks !== undefined || c.spend !== undefined
  })
  if (headIdx < 0) return { source: 'other', found: {}, rows: [], skipped: 0, error: 'No impressions, clicks or spend column was found. Export the report as CSV with those columns.' }
  const headers = table[headIdx]
  const cols = findColumns(headers)
  const found: ParsedReport['found'] = {}
  for (const [k, i] of Object.entries(cols)) found[k as CsvColumn] = headers[i as number]
  const headerCurrency = currencyFromHeader(cols.spend !== undefined ? headers[cols.spend] : undefined)
  const rows: CsvRow[] = []
  let skipped = 0
  for (const r of table.slice(headIdx + 1, headIdx + 1 + MAX_CSV_ROWS)) {
    const name = (cols.name !== undefined ? r[cols.name] : '')?.trim().slice(0, 160) ?? ''
    if (TOTAL_ROW.test(fold(name || r[0] || ''))) { skipped++; continue }
    const impressions = Math.round(parseNumber(cols.impressions !== undefined ? r[cols.impressions] : ''))
    const clicks = Math.round(parseNumber(cols.clicks !== undefined ? r[cols.clicks] : ''))
    const spendCents = Math.round(parseNumber(cols.spend !== undefined ? r[cols.spend] : '') * 100)
    if (!impressions && !clicks && !spendCents) { skipped++; continue }
    const refCell = r.map((c) => REF_RE.exec(c ?? '')).find(Boolean)
    const rowCurrency = cols.currency !== undefined ? (r[cols.currency] ?? '').trim().toUpperCase() : ''
    rows.push({
      name: name || '(no name)',
      ref: refCell ? refCell[1].toLowerCase() : null,
      impressions,
      clicks,
      spendCents,
      currency: /^[A-Z]{3}$/.test(rowCurrency) ? rowCurrency : headerCurrency ?? fallbackCurrency.toUpperCase(),
    })
  }
  return { source: guessSource(headers), found, rows, skipped, error: rows.length ? null : 'The report has no rows with numbers.' }
}

/** Rows summed per ref (several days or placements of one ad), only rows that have a ref. */
export function sumByRef(rows: CsvRow[]): Array<{ ref: string; impressions: number; clicks: number; spendCents: number; currency: string }> {
  const by = new Map<string, { ref: string; impressions: number; clicks: number; spendCents: number; currency: string }>()
  for (const r of rows) {
    if (!r.ref) continue
    const k = `${r.ref}|${r.currency}`
    const hit = by.get(k) ?? { ref: r.ref, impressions: 0, clicks: 0, spendCents: 0, currency: r.currency }
    hit.impressions += r.impressions
    hit.clicks += r.clicks
    hit.spendCents += r.spendCents
    by.set(k, hit)
  }
  return [...by.values()]
}

/** The owner's hand assignment of a row with no ref (null takes it back). */
export function assignRef(rows: CsvRow[], index: number, ref: string | null): CsvRow[] {
  return rows.map((r, i) => (i === index ? { ...r, ref: ref && REF_RE.test(ref) ? ref.toLowerCase() : null } : r))
}
