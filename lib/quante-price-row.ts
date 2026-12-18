// How one value of the full price table is shown on the Quante overview (owner 2026-12-18: „ne tolik
// textu, aspoň ať je to srovnané“). The words stay exactly what quantePriceTable() says — the Terms
// print the same rows — only split into the price (bold, right-aligned) and the detail under it, and
// the repeated „při chybě se vrací“ becomes one ↺ mark with a legend above the table. Pure.

/** The refund words the price rows end with, in every language of the site. */
const REFUND = /,\s*(při chybě se vrací|refunded on failure|bei Fehlern erstattet|при ошибке возвращаем)$/

export interface PriceRowValue {
  /** The price itself: „6 kreditů za sekundu“. */
  main: string
  /** The rest of the same sentence: „5 s = 30 kreditů, 30 s = 180 kreditů“ (or ''). */
  note: string
  /** Credits come back when the action fails. */
  refund: boolean
}

/** Splits at the first „, “ or at a bracket that closes the value: „6 kreditů za sekundu (5 s = 30 …)“
 *  → main + note. A bracket inside the price („koncept (480p) 2 kredity …“) is not a split point. */
export function splitPriceValue(value: string): PriceRowValue {
  let v = value.trim()
  const refund = REFUND.test(v)
  if (refund) v = v.replace(REFUND, '')
  const comma = v.indexOf(', ')
  const open = v.indexOf(' (')
  const closesAtEnd = open > 0 && v.endsWith(')') && v.indexOf(')', open) === v.length - 1
  const at = [comma, closesAtEnd ? open : -1].filter((i) => i > 0).sort((a, b) => a - b)[0]
  if (at === undefined) return { main: v, note: '', refund }
  const main = v.slice(0, at).trim()
  let note = v.slice(at + (at === comma ? 2 : 1)).trim()
  if (at === open && note.startsWith('(') && note.endsWith(')')) note = note.slice(1, -1)
  return { main, note, refund }
}
