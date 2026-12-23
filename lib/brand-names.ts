// The one list of names people see (CLAUDE.md §13zzg, owner 2026-12-22): everything is AssetraDigital,
// the tools are Studio, Import, Audit, Ads, Edit, Sandbox and Creator. „Quante“ and the Q* names are
// internal history: routes (/qads, /qbox/mcp …), API paths, MCP tool names, `qbx_` keys, tables and
// file names keep them, words on a page never do. Pure, no imports (the tests load it directly).

export const BRAND = 'AssetraDigital'

/** The tools, by their internal (code) name. The same word in every language: they are names. */
export const TOOL_NAMES = {
  studio: 'Studio',
  import: 'Import',
  audit: 'Audit',
  ads: 'Ads',
  edit: 'Edit',
  sandbox: 'Sandbox',
  creator: 'Creator',
} as const

export type ToolKey = keyof typeof TOOL_NAMES

/** Each former public name → the name people see now. Longest first, so „QuanteCode“ wins over „Quante“. */
export const FORMER_NAMES: ReadonlyArray<readonly [string, string]> = [
  ['QuanteCode', BRAND],
  ['Quante', BRAND],
  ['Qads', TOOL_NAMES.ads],
  ['Qscan', TOOL_NAMES.import],
  ['Qgent', TOOL_NAMES.audit],
  ['Qdit', TOOL_NAMES.edit],
  ['Qbox', TOOL_NAMES.sandbox],
  ['Q-LIVE', 'Go live'],
]

/** A former name used as a word in text. Never matches inside an address (/qads, quantecode.com,
 *  quantecode.com/qbox/mcp): those are lower case and stay exactly as they are. */
export const FORMER_NAME_RE = /(?<![\w./-])(QuanteCode|Quante|Qads|Qscan|Qgent|Qdit|Qbox|Q-LIVE)(?![\w-])/g

/** True when text a person reads still carries a former name. */
export function hasFormerName(text: string): boolean {
  FORMER_NAME_RE.lastIndex = 0
  const hit = FORMER_NAME_RE.test(text)
  FORMER_NAME_RE.lastIndex = 0
  return hit
}

/**
 * The safety net for text that comes from the database (changelog rows, drafts written before the
 * rename): every former name as a word becomes today's name. Addresses are left alone. Entries are
 * rewritten by hand; this only makes sure an old row never shows an old name.
 */
export function withPublicNames(text: string): string {
  return text.replace(FORMER_NAME_RE, (name) => FORMER_NAMES.find(([old]) => old === name)?.[1] ?? name)
}
