// Translating the homepage and the tool pages (app/(home), owner 2026-12-23 on a card: „Česky, ostatní
// přepínačem“). Their words stay written in English in content/home.ts, content/tools.ts and the
// components; Czech, German and Russian are dictionaries keyed by the English text
// (content/home-i18n/*.ts, rows [en, cs, de, ru]). Numbers come from the code that charges them, so a
// row may write them as `{n}`: the English is matched with its numbers taken out and the same numbers,
// in the same order, go into the translation. A text without a row stays English — the tests list
// every one. Pure: no I/O, safe on the server and in the browser.

import { ruPlural, type SiteLang } from './site-lang'

export type HomeRow = readonly [en: string, cs: string, de: string, ru: string]
type Other = Exclude<SiteLang, 'en'>
export type HomeDict = Readonly<Record<Other, ReadonlyMap<string, string>>>

const COL: Record<Other, 1 | 2 | 3> = { cs: 1, de: 2, ru: 3 }
/** A number as the pages print it: 12, 1,000, 9.99, 14 990. */
const NUM = /\d+(?:[.,\u202f\u00a0 ]\d+)*/g

/** Whitespace is not part of a key: JSX text and long literals wrap differently. */
export const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
/** The key of a text: its numbers become `{n}` (a row may be written either way). */
export const shape = (s: string) => norm(s).replace(NUM, '{n}')

export function homeDict(...groups: readonly (readonly HomeRow[])[]): HomeDict {
  const out = { cs: new Map<string, string>(), de: new Map<string, string>(), ru: new Map<string, string>() }
  for (const rows of groups) {
    for (const r of rows) {
      const k = shape(r[0])
      for (const l of ['cs', 'de', 'ru'] as const) out[l].set(k, r[COL[l]])
    }
  }
  return out
}

/** The translation of `en`, or null when there is no row. */
export function lookup(d: HomeDict, lang: SiteLang, en: string): string | null {
  if (lang === 'en') return en
  const pat = d[lang].get(shape(en))
  if (pat === undefined) return null
  const nums = norm(en).match(NUM) ?? []
  let i = 0
  return pat.replace(/\{n\}/g, () => nums[i++] ?? '')
}

/** One text in `lang`; leading / trailing spaces of the English are kept (JSX text next to markup). */
export function homeTr(d: HomeDict, lang: SiteLang, en: string): string {
  if (lang === 'en' || !en) return en
  const hit = lookup(d, lang, en)
  if (hit === null) return en
  return (/^\s/.test(en) ? ' ' : '') + hit + (/\s$/.test(en) ? ' ' : '')
}

/** Keys whose values are addresses, ids or form values, never words: never translated. */
const KEEP = new Set(['id', 'href', 'page', 'url', 'need', 'img', 'src', 'clip', 'd', 'og', 'ink', 'bar', 'state', 'talk', 'terms'])

/** A deep copy of `value` with every string in `lang` (content objects of content/home.ts, tools.ts). */
export function homeTx<T>(d: HomeDict, lang: SiteLang, value: T): T {
  if (lang === 'en') return value
  const walk = (v: unknown, key: string | null): unknown => {
    if (typeof v === 'string') return key !== null && KEEP.has(key) ? v : homeTr(d, lang, v)
    if (Array.isArray(v)) return v.map((x) => walk(x, key))
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      const o: Record<string, unknown> = {}
      for (const [k, x] of Object.entries(v)) o[k] = walk(x, k)
      return o
    }
    return v
  }
  return walk(value, null) as T
}

/** Links of these pages carry `?lang=en` for the app (it speaks four languages, Czech without it). */
export const withLang = (href: string, lang: SiteLang) => href.replace(/([?&])lang=en\b/, `$1lang=${lang}`)

/** The word „credit“ for `n` in `lang` (Czech and Russian have three forms). */
export function creditWord(n: number, lang: SiteLang): string {
  if (lang === 'cs') return n === 1 ? 'kredit' : n >= 2 && n <= 4 ? 'kredity' : 'kreditů'
  if (lang === 'ru') return ruPlural(n, 'кредит', 'кредита', 'кредитов')
  if (lang === 'de') return n === 1 ? 'Credit' : 'Credits'
  return n === 1 ? 'credit' : 'credits'
}
