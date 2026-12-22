import { cookies } from 'next/headers'
import { pickLang, LANG_COOKIE, type QuanteLang } from '@/lib/quante-lang'

/** /creator speaks Czech or English: `?lang=` → the q_lang cookie → Czech (never the browser's guess). */
export async function creatorLang(query: unknown): Promise<QuanteLang> {
  const jar = await cookies()
  return pickLang({ query, cookie: jar.get(LANG_COOKIE)?.value })
}
