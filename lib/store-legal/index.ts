// A code-gen store's legal pages in every store language (CLAUDE.md §13zh). The store asks
// GET /api/store/legal with the visitor's language; the page is written here from the merchant's
// saved business info. Pure: __tests__/store-i18n.test.mjs renders every page in every language.

import type { StoreLang } from '@/lib/store-template/i18n-strings'
import type { BusinessInfo } from '@/types/business'
import { cs } from './cs.ts'
import { de } from './de.ts'
import { en } from './en.ts'
import { fr } from './fr.ts'
import { sk } from './sk.ts'
import type { LegalCtx, LegalPack, LegalPage } from './shared.ts'

export type { LegalCtx, LegalPage, LegalSection } from './shared.ts'
export { LEGAL_TEXTS_DATE, COI, UOOU } from './shared.ts'

export const LEGAL_PACKS: Record<StoreLang, LegalPack> = { cs, en, sk, de, fr }

export const LEGAL_PAGE_IDS = ['terms', 'privacy', 'cookies', 'contact'] as const
export type LegalPageId = (typeof LEGAL_PAGE_IDS)[number]

/** Czech law applies to the terms when the seller is in the Czech Republic or has not said where
 *  (the platform's merchants are Czech unless they say otherwise). */
export function isCzechSeller(b: BusinessInfo): boolean {
  const c = (b.country || '').trim().toUpperCase()
  return c === '' || c === 'CZ'
}

export function storeLegalPage(page: LegalPageId, lang: StoreLang, ctx: Omit<LegalCtx, 'czech'>): LegalPage {
  const full: LegalCtx = { ...ctx, czech: isCzechSeller(ctx.b) }
  return { ...LEGAL_PACKS[lang][page](full), lang }
}
