// The website's dictionary on the server: the content rows + the components' own words.
// Client components get translated data as props or use ./client (a small dictionary of their own).

import { dict, tr, trf, tx } from '@/lib/web-i18n'
import { webLang } from '@/lib/web-lang'
import type { SiteLang } from '@/lib/site-lang'
import { ROWS_AGENTS, ROWS_AI, ROWS_DATA_LABELS, ROWS_DOCTHINK, ROWS_EL_SKLAD, ROWS_KAPSA, ROWS_LEGAL, ROWS_PRO, ROWS_PRODUCTS, ROWS_SITE, ROWS_TOOLS } from './content'
import { ROWS_UI } from './ui'
import { ROWS_CLIENT } from './client-rows'

export const WEB_DICT = dict(ROWS_AI, ROWS_SITE, ROWS_PRODUCTS, ROWS_KAPSA, ROWS_EL_SKLAD, ROWS_DOCTHINK, ROWS_AGENTS, ROWS_DATA_LABELS, ROWS_LEGAL, ROWS_PRO, ROWS_TOOLS, ROWS_UI, ROWS_CLIENT)

/** Content (an object, array or text) in the language being rendered. */
export const L = <T,>(value: T, lang: SiteLang = webLang()): T => tx(WEB_DICT, lang, value)
/** One of the components' own Czech texts in the language being rendered. */
export const t = (cs: string, lang: SiteLang = webLang()): string => tr(WEB_DICT, lang, cs)
/** A text with `{slots}`. */
export const tf = (cs: string, vars: Record<string, string | number>, lang: SiteLang = webLang()): string => trf(WEB_DICT, lang, cs, vars)
