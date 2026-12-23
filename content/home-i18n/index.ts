// Server side of the homepage + tool page translations (lib/home-i18n.ts): `t('English')`,
// `tx(object)` and `links()` in the language being rendered (lib/home-lang.ts).
import { creditWord, homeDict, homeTr, homeTx, withLang } from '@/lib/home-i18n'
import { homeLang } from '@/lib/home-lang'
import { LINKS } from '@/content/home'
import { ROWS_HOME } from './home'
import { ROWS_TOOLS } from './tools'
import { ROWS_PRICING } from './pricing'
import { ROWS_CLIENT } from './client-rows'

export const HOME_DICT = homeDict(ROWS_HOME, ROWS_TOOLS, ROWS_PRICING, ROWS_CLIENT)

export const t = (en: string) => homeTr(HOME_DICT, homeLang(), en)
export const tx = <T,>(v: T): T => homeTx(HOME_DICT, homeLang(), v)

/** „1 credit“, „10 credits“ in the page's language. */
export const crWord = (n: number) => creditWord(n, homeLang())
export const cr = (n: number) => `${n} ${crWord(n)}`

type Links = { -readonly [K in keyof typeof LINKS]: string }
/** The page's links with the app's `?lang=` in the page's language. */
export function links(): Links {
  const lang = homeLang()
  return Object.fromEntries(Object.entries(LINKS).map(([k, v]) => [k, withLang(v, lang)])) as Links
}
