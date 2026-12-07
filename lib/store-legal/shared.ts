// What every language of a code-gen store's legal pages shares (CLAUDE.md §13zh): the page shape
// the store renders, the facts a page is built from, and the words for the ad networks a store
// switched on. Pure: no I/O, so __tests__/store-i18n.test.mjs loads every language straight away.

import type { BusinessInfo, PaymentsInfo, ShippingInfo } from '@/types/business'
import type { MarketingTool } from '@/lib/marketing/model'
import type { StoreLang } from '@/lib/store-template/i18n-strings'

export interface LegalSection {
  heading?: string
  body: string[] // paragraphs (a line break inside one is kept: the store renders pre-line)
}

export interface LegalPage {
  title: string
  sections: LegalSection[]
  /** The language the page is written in. */
  lang?: StoreLang
}

export interface LegalCtx {
  b: BusinessInfo
  p: PaymentsInfo | null
  s: ShippingInfo | null
  /** The ad networks switched on (named in the privacy and cookie policies). */
  tools: MarketingTool[]
  /** The languages the store offers: a contract can be concluded in any of them. */
  langs: StoreLang[]
  /** The seller is in the Czech Republic (or has not said where): terms under Czech law. */
  czech: boolean
}

export interface LegalPack {
  terms(ctx: LegalCtx): LegalPage
  privacy(ctx: LegalCtx): LegalPage
  cookies(ctx: LegalCtx): LegalPage
  contact(ctx: LegalCtx): LegalPage
}

/** The date the texts were last changed (shown as „valid from“). Change it with the texts. */
export const LEGAL_TEXTS_DATE = '2026-12-07'

export function textsDate(lang: StoreLang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(LEGAL_TEXTS_DATE + 'T12:00:00Z'))
  } catch {
    return LEGAL_TEXTS_DATE
  }
}

export function countryName(code: string, lang: StoreLang): string {
  const c = (code || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return code || ''
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(c) ?? c
  } catch {
    return c
  }
}

export function fullAddress(b: BusinessInfo, lang: StoreLang): string {
  const city = [b.postalCode, b.city].filter(Boolean).join(' ')
  return [b.street, city, b.country ? countryName(b.country, lang) : ''].filter(Boolean).join(', ')
}

/** „a, b and c“ in the page's language. */
export function listOf(items: string[], and: string): string {
  const xs = items.filter(Boolean)
  if (xs.length <= 1) return xs.join('')
  return xs.slice(0, -1).join(', ') + ' ' + and + ' ' + xs[xs.length - 1]
}

/** Each language's name in the page's language (for „the contract can be concluded in …“). */
export const LANG_NAMES_IN: Record<StoreLang, Record<StoreLang, string>> = {
  cs: { cs: 'čeština', en: 'angličtina', sk: 'slovenština', de: 'němčina', fr: 'francouzština' },
  en: { cs: 'Czech', en: 'English', sk: 'Slovak', de: 'German', fr: 'French' },
  sk: { cs: 'čeština', en: 'angličtina', sk: 'slovenčina', de: 'nemčina', fr: 'francúzština' },
  de: { cs: 'Tschechisch', en: 'Englisch', sk: 'Slowakisch', de: 'Deutsch', fr: 'Französisch' },
  fr: { cs: 'tchèque', en: 'anglais', sk: 'slovaque', de: 'allemand', fr: 'français' },
}

export type ToolId = MarketingTool['id']

/** What each ad network does and its cookies, in each language (the provider names stay as they are). */
export const TOOL_TEXT: Record<StoreLang, Record<ToolId, { purpose: string; cookies: string }>> = {
  cs: {
    ga4: { purpose: 'souhrnně měří návštěvy, prohlížené stránky a nákupy', cookies: '_ga, _ga_* (až 2 roky)' },
    meta: { purpose: 'měří naše reklamy na Facebooku a Instagramu a zobrazuje vám relevantní reklamy', cookies: '_fbp, _fbc (až 90 dní)' },
    tiktok: { purpose: 'měří naše reklamy na TikToku a zobrazuje vám relevantní reklamy', cookies: '_ttp, ttcsid (až 13 měsíců)' },
    googleAds: { purpose: 'měří nákupy z našich reklam v Googlu a zobrazuje vám relevantní reklamy', cookies: '_gcl_au, _gcl_aw (až 90 dní)' },
    sklik: { purpose: 'měří naše reklamy v Skliku a na Zboží.cz a zobrazuje vám relevantní reklamy', cookies: 'sid, udid (Seznam)' },
  },
  en: {
    ga4: { purpose: 'counts visits, pages and purchases in aggregate', cookies: '_ga, _ga_* (up to 2 years)' },
    meta: { purpose: 'measures our Facebook and Instagram ads and shows you relevant ones', cookies: '_fbp, _fbc (up to 90 days)' },
    tiktok: { purpose: 'measures our TikTok ads and shows you relevant ones', cookies: '_ttp, ttcsid (up to 13 months)' },
    googleAds: { purpose: 'measures purchases from our Google ads and shows you relevant ones', cookies: '_gcl_au, _gcl_aw (up to 90 days)' },
    sklik: { purpose: 'measures our Sklik and Zboží.cz ads and shows you relevant ones', cookies: 'sid, udid (Seznam)' },
  },
  sk: {
    ga4: { purpose: 'súhrnne meria návštevy, zobrazené stránky a nákupy', cookies: '_ga, _ga_* (až 2 roky)' },
    meta: { purpose: 'meria naše reklamy na Facebooku a Instagrame a zobrazuje vám relevantné reklamy', cookies: '_fbp, _fbc (až 90 dní)' },
    tiktok: { purpose: 'meria naše reklamy na TikToku a zobrazuje vám relevantné reklamy', cookies: '_ttp, ttcsid (až 13 mesiacov)' },
    googleAds: { purpose: 'meria nákupy z našich reklám v Googli a zobrazuje vám relevantné reklamy', cookies: '_gcl_au, _gcl_aw (až 90 dní)' },
    sklik: { purpose: 'meria naše reklamy v Skliku a na Zboží.cz a zobrazuje vám relevantné reklamy', cookies: 'sid, udid (Seznam)' },
  },
  de: {
    ga4: { purpose: 'zählt Besuche, aufgerufene Seiten und Käufe in zusammengefasster Form', cookies: '_ga, _ga_* (bis zu 2 Jahre)' },
    meta: { purpose: 'misst unsere Werbung auf Facebook und Instagram und zeigt Ihnen passende Werbung', cookies: '_fbp, _fbc (bis zu 90 Tage)' },
    tiktok: { purpose: 'misst unsere Werbung auf TikTok und zeigt Ihnen passende Werbung', cookies: '_ttp, ttcsid (bis zu 13 Monate)' },
    googleAds: { purpose: 'misst Käufe aus unseren Google-Anzeigen und zeigt Ihnen passende Werbung', cookies: '_gcl_au, _gcl_aw (bis zu 90 Tage)' },
    sklik: { purpose: 'misst unsere Werbung bei Sklik und Zboží.cz und zeigt Ihnen passende Werbung', cookies: 'sid, udid (Seznam)' },
  },
  fr: {
    ga4: { purpose: 'mesure de façon agrégée les visites, les pages consultées et les achats', cookies: '_ga, _ga_* (jusqu’à 2 ans)' },
    meta: { purpose: 'mesure nos publicités sur Facebook et Instagram et vous montre des publicités pertinentes', cookies: '_fbp, _fbc (jusqu’à 90 jours)' },
    tiktok: { purpose: 'mesure nos publicités sur TikTok et vous montre des publicités pertinentes', cookies: '_ttp, ttcsid (jusqu’à 13 mois)' },
    googleAds: { purpose: 'mesure les achats issus de nos annonces Google et vous montre des publicités pertinentes', cookies: '_gcl_au, _gcl_aw (jusqu’à 90 jours)' },
    sklik: { purpose: 'mesure nos publicités Sklik et Zboží.cz et vous montre des publicités pertinentes', cookies: 'sid, udid (Seznam)' },
  },
}

/** A tool's name in a language (only the Sklik one carries words). */
export function toolName(t: MarketingTool, lang: StoreLang): string {
  if (t.id !== 'sklik') return t.name
  const words: Record<StoreLang, string> = {
    cs: 'Sklik – měření událostí Seznamu', en: 'Sklik – Seznam event measurement', sk: 'Sklik – meranie udalostí Seznamu',
    de: 'Sklik – Ereignismessung von Seznam', fr: 'Sklik – mesure des événements de Seznam',
  }
  return words[lang]
}

export function toolLine(t: MarketingTool, lang: StoreLang, cookiesWord: string): string {
  const x = TOOL_TEXT[lang][t.id]
  return `${toolName(t, lang)} (${t.provider}): ${x.purpose}. ${cookiesWord}: ${x.cookies}.`
}

/** The Czech Trade Inspection Authority — the out-of-court dispute body for Czech sellers. */
export const COI = {
  name: 'Česká obchodní inspekce',
  address: 'Gorazdova 1969/24, 120 00 Praha 2',
  ico: '00020869',
  adrUrl: 'https://coi.gov.cz/informace-o-adr/',
  web: 'https://coi.gov.cz',
}

/** The Czech data protection authority. */
export const UOOU = {
  name: 'Úřad pro ochranu osobních údajů',
  address: 'Pplk. Sochora 27, 170 00 Praha 7',
  web: 'https://uoou.gov.cz',
}
