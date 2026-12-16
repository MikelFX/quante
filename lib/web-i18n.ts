// Translating the AssetraDigital website (owner 2026-12-16: „klasický výběr ruční jazyků… z angličtiny,
// češtiny, němčiny a ruštiny… na všech stránkách“). The website's words stay written in Czech in
// content/assetra/*.ts and the components; every other language is a dictionary keyed by the Czech
// text (content/assetra/i18n/*.ts, rows [cs, en, de, ru]). A text without a row stays Czech — the
// tests list every Czech text that has none. Pure: no I/O, safe on the server and in the browser.

import type { SiteLang } from './site-lang'

export type Row = readonly [cs: string, en: string, de: string, ru: string]
type Other = Exclude<SiteLang, 'cs'>
export type Dict = Readonly<Record<Other, ReadonlyMap<string, string>>>

const COL: Record<Other, 1 | 2 | 3> = { en: 1, de: 2, ru: 3 }

/** Whitespace is not part of a key: JSX text and long literals wrap differently. */
export const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

export function dict(...groups: readonly (readonly Row[])[]): Dict {
  const out = { en: new Map<string, string>(), de: new Map<string, string>(), ru: new Map<string, string>() }
  for (const rows of groups) {
    for (const r of rows) {
      const k = norm(r[0])
      for (const l of ['en', 'de', 'ru'] as const) out[l].set(k, r[COL[l]])
    }
  }
  return out
}

/** One text in `lang`; leading / trailing spaces of the Czech are kept (JSX text next to markup). */
export function tr(d: Dict, lang: SiteLang, cs: string): string {
  if (lang === 'cs' || !cs) return cs
  const hit = d[lang].get(norm(cs))
  if (hit === undefined) return cs
  const lead = /^\s/.test(cs) ? ' ' : ''
  const trail = /\s$/.test(cs) ? ' ' : ''
  return lead + hit + trail
}

/** A text with `{name}` slots: the Czech pattern is translated first, then the values go in. */
export function trf(d: Dict, lang: SiteLang, cs: string, vars: Record<string, string | number>): string {
  return tr(d, lang, cs).replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

/**
 * Keys whose string values are addresses, ids or form values, never words on the page: they are not
 * translated even when the same Czech text has a row (a lead form's need is sent in Czech, the
 * server knows only those).
 */
export const KEEP_KEYS: ReadonlySet<string> = new Set(['href', 'path', 'id', 'slug', 'src', 'need', 'potreba', 'target', 'via', 'url', 'poster', 'video'])

/** A deep copy of `value` with every translatable string in `lang`. Functions and other objects stay. */
export function tx<T>(d: Dict, lang: SiteLang, value: T): T {
  if (lang === 'cs') return value
  const walk = (v: unknown, key: string | null): unknown => {
    if (typeof v === 'string') return key !== null && KEEP_KEYS.has(key) ? v : tr(d, lang, v)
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

/** Does this look like words a visitor reads (as opposed to an id, a path or a number)? */
export function looksLikeText(s: string): boolean {
  const t = norm(s)
  return (/[A-Za-zÀ-ž]{2}/.test(t) && /\s/.test(t)) || /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(t)
}
