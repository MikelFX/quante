// What's new (quantecode.com/changelog), every entry in the four languages of the website
// (lib/site-lang.ts). The database (changelog_entries, managed in /admin) decides WHICH entries are
// published and holds their English; the words in the other languages live here, keyed by the entry's
// slug, so they are reviewed like any other copy and need no long SQL. An entry the admin adds later
// without a line here shows in English (marked lang="en") until its translation is added.
// `npm run changelog:sql` (scripts/changelog-sql.mjs) writes the SQL that puts the English into the table.
// Names only from lib/brand-names.ts: no former product name in any language (test).
import type { ChangelogTag } from '@/lib/changelog'
import type { SiteLang } from '@/lib/site-lang'
import { DECEMBER } from './december'
import { NOVEMBER } from './november'
import { EARLIER } from './earlier'

/** Title + text of one entry in one language. Text: paragraphs, lines starting with "- " are a list. */
export type EntryWords = readonly [title: string, description: string]

export interface ChangelogEntry {
  slug: string
  date: string
  tags: readonly ChangelogTag[]
  words: Record<SiteLang, EntryWords>
}

/** Newest first. */
export const CHANGELOG: readonly ChangelogEntry[] = [...DECEMBER, ...NOVEMBER, ...EARLIER]

const BY_SLUG = new Map(CHANGELOG.map((e) => [e.slug, e]))

/** The entry's words in `lang`, or null when this entry has no translation (show the English). */
export function entryWords(slug: string | null | undefined, lang: SiteLang): EntryWords | null {
  if (!slug) return null
  return BY_SLUG.get(slug)?.words[lang] ?? null
}

/** The page's own words. */
export const PAGE_WORDS: Record<SiteLang, { title: string; titleEm: string; lead: string; tagsLabel: string; inEnglish: string; description: string }> = {
  en: { title: 'What’s', titleEm: 'new', lead: 'Everything that changed in the tools, newest first.', tagsLabel: 'Kind of change', inEnglish: 'In English only for now.', description: 'What changed in the AssetraDigital tools, newest first: new things, fixes and what got better.' },
  cs: { title: 'Co je', titleEm: 'nového', lead: 'Všechno, co se v nástrojích změnilo, od nejnovějšího.', tagsLabel: 'Druh změny', inEnglish: 'Zatím jen anglicky.', description: 'Co se změnilo v nástrojích AssetraDigital, od nejnovějšího: novinky, opravy a co je lepší.' },
  de: { title: 'Was ist', titleEm: 'neu', lead: 'Alles, was sich in den Werkzeugen geändert hat, das Neueste zuerst.', tagsLabel: 'Art der Änderung', inEnglish: 'Vorerst nur auf Englisch.', description: 'Was sich in den Werkzeugen von AssetraDigital geändert hat, das Neueste zuerst: Neues, Korrekturen und Verbesserungen.' },
  ru: { title: 'Что', titleEm: 'нового', lead: 'Всё, что изменилось в инструментах, начиная с последнего.', tagsLabel: 'Тип изменения', inEnglish: 'Пока только на английском.', description: 'Что изменилось в инструментах AssetraDigital, начиная с последнего: новое, исправления и улучшения.' },
}

/** The sticker words of the tags (colours stay in lib/changelog.ts TAG_LOOK). */
export const TAG_WORDS: Record<SiteLang, Record<ChangelogTag, string>> = {
  en: { feature: 'New', bugfix: 'Fixed', platform: 'Under the hood', ai: 'AI', design: 'Look', domains: 'Domains', reliability: 'Reliability' },
  cs: { feature: 'Novinka', bugfix: 'Oprava', platform: 'Pod kapotou', ai: 'AI', design: 'Vzhled', domains: 'Domény', reliability: 'Spolehlivost' },
  de: { feature: 'Neu', bugfix: 'Behoben', platform: 'Unter der Haube', ai: 'KI', design: 'Aussehen', domains: 'Domains', reliability: 'Zuverlässigkeit' },
  ru: { feature: 'Новое', bugfix: 'Исправлено', platform: 'Под капотом', ai: 'ИИ', design: 'Внешний вид', domains: 'Домены', reliability: 'Надёжность' },
}

/** Locale for month names. */
export const DATE_LOCALE: Record<SiteLang, string> = { en: 'en-GB', cs: 'cs-CZ', de: 'de-DE', ru: 'ru-RU' }
