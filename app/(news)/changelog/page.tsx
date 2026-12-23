// Entries live in the changelog_entries table (managed from /admin).
// Falls back to content/changelog (the English of the reviewed entries) ONLY if the query succeeds but
// the table is empty. The words in Czech, German and Russian come from content/changelog, keyed by the
// entry's slug; the page speaks the language the visitor picked (`?lang=` → q_lang cookie → Czech, like
// every tool page, lib/quante-lang.ts pickSiteLang), and an entry without a translation shows in English
// with lang="en". Every text also goes through withPublicNames (lib/brand-names.ts), so a row written
// before the rename never shows a former product name.
// If the query fails, we log loudly and (in dev) render a visible banner.
//
// V2 (2026-08-07): switched from `revalidate = 60` (ISR + on-demand revalidatePath
// from the admin API) to `dynamic = 'force-dynamic'`. Rationale: on-demand
// revalidation already made the 60s window mostly theoretical, but it still relied
// on revalidatePath() firing correctly on every mutation path (and we already got
// bitten once by a caching bug here — see docs/changelog-findings.md). This page's
// traffic is low and the query is a single indexed select on a tiny table, so the
// cost of hitting Supabase on every request is negligible. force-dynamic makes
// "always fresh" a guarantee of the render path itself instead of a property that
// depends on every mutation call site remembering to invalidate the right cache —
// one less class of bug. For visitors who already have the tab open, see
// <ChangelogLiveRefresh> below, which polls in the background.

import { supabaseAdmin } from '@/lib/supabase/admin'
import { cookies } from 'next/headers'
import { CHANGELOG, DATE_LOCALE, PAGE_WORDS, TAG_WORDS, entryWords } from '@/content/changelog'
import { TAG_LOOK, isChangelogTag } from '@/lib/changelog'
import { withPublicNames } from '@/lib/brand-names'
import { LANG_COOKIE, pickSiteLang } from '@/lib/quante-lang'
import { langAlternates, langUrl, type SiteLang } from '@/lib/site-lang'
import { buildMetadata } from '@/lib/seo'
import { Bag } from '@/components/cream/Bag'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import { ChangelogLiveRefresh } from './ChangelogLiveRefresh'
import './changelog.css'

export const dynamic = 'force-dynamic'

type Search = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

async function pageLang(searchParams: Search): Promise<SiteLang> {
  const [q, jar] = await Promise.all([searchParams, cookies()])
  return pickSiteLang({ query: one(q.lang), cookie: jar.get(LANG_COOKIE)?.value })
}

export async function generateMetadata({ searchParams }: { searchParams: Search }) {
  const lang = await pageLang(searchParams)
  const words = PAGE_WORDS[lang]
  const meta = buildMetadata({
    title: `${words.title} ${words.titleEm}`,
    description: words.description,
    path: langUrl('/changelog', lang),
  })
  return { ...meta, alternates: { ...meta.alternates, languages: langAlternates('/changelog') } }
}

/** The English of the reviewed entries, for an empty table. */
const fallbackEntries: Entry[] = CHANGELOG.map((e) => ({ date: e.date, slug: e.slug, tags: [...e.tags], title: e.words.en[0], description: e.words.en[1] }))

interface Entry {
  id?: string
  date: string
  title: string
  description: string
  tags: string[]
  slug?: string | null
}

function groupByMonth(items: Entry[]) {
  const groups: Record<string, Entry[]> = {}
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date))
  for (const item of sorted) {
    const [year, month] = item.date.split('-')
    const key = `${year}-${month}`
    if (!groups[key]) groups[key] = []
    groups[key].push(item)
  }
  return groups
}

function formatMonthKey(key: string, lang: SiteLang) {
  const [year, month] = key.split('-')
  const s = new Date(Number(year), Number(month) - 1).toLocaleDateString(DATE_LOCALE[lang], { month: 'long', year: 'numeric' })
  return s.charAt(0).toLocaleUpperCase(DATE_LOCALE[lang]) + s.slice(1)
}

function formatDay(date: string) {
  const [, , day] = date.split('-')
  return Number(day)
}

/** An entry's text: paragraphs, and lines that start with "- " as a list. */
function Text({ children }: { children: string }) {
  const lines = children.split('\n').map((l) => l.trim()).filter(Boolean)
  const blocks: { list: boolean; lines: string[] }[] = []
  for (const l of lines) {
    const list = /^[-*•]\s+/.test(l)
    const last = blocks[blocks.length - 1]
    if (list && last?.list) last.lines.push(l.replace(/^[-*•]\s+/, ''))
    else blocks.push({ list, lines: [l.replace(/^[-*•]\s+/, '')] })
  }
  return blocks.map((b, i) => b.list
    ? <ul key={i}>{b.lines.map((l) => <li key={l}>{l}</li>)}</ul>
    : <p key={i}>{b.lines[0]}</p>)
}

export default async function ChangelogPage({ searchParams }: { searchParams: Search }) {
  const lang = await pageLang(searchParams)
  const words = PAGE_WORDS[lang]
  // .eq('published', true) — V3: excludes drafts auto-created by the Vercel
  // deploy webhook (app/api/webhooks/vercel-deploy) until an admin approves
  // them in /admin. Requires supabase/migration-changelog-v3.sql to have run;
  // until then this errors (unknown column) and falls back to the static
  // JSON below, same as any other query failure — see `source` tracking.
  const { data, error } = await supabaseAdmin
    .from('changelog_entries')
    .select('id, date, title, description, tags, slug')
    .eq('published', true)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  let entries: Entry[]
  let queryFailed = false

  // `source` answers, unambiguously and observably, the question that used to be
  // guesswork from the outside: is this page rendering real DB rows, or silently
  // sitting on the static fallback? Surfaced below via a hidden marker (see
  // data-changelog-source) rather than only a dev-only banner, so it's checkable
  // in production too (view-source, or `curl | grep data-changelog-source`)
  // without needing DB or Vercel log access.
  let source: 'db' | 'fallback-error' | 'fallback-empty'

  if (error) {
    console.error('[changelog] query failed:', error)
    queryFailed = true
    entries = fallbackEntries
    source = 'fallback-error'
  } else if (!data || data.length === 0) {
    entries = fallbackEntries
    source = 'fallback-empty'
  } else {
    entries = data as Entry[]
    source = 'db'
  }

  const groups = groupByMonth(entries)
  const showDbWarning = queryFailed && process.env.NODE_ENV !== 'production'

  return (
    <>
    <CreamNav lang={lang} />
    <main>
    <div className="nw">
      {/* Invisible to visitors: says whether the page shows DB rows or the static fallback, so it can be
          checked in production without a banner or log access. */}
      <span data-changelog-source={source} style={{ display: 'none' }} aria-hidden="true" />
      <ChangelogLiveRefresh />
      {showDbWarning && (
        <div className="q-note" data-c="err">
          The changelog database is unavailable, this is the static fallback. Check the server log and
          run <code>npx tsx scripts/check-changelog.ts</code>.
        </div>
      )}

      <header>
        <Bag size={96} color="blue" />
        <h1 className="q-h1">{words.title} <em>{words.titleEm}</em></h1>
        <p>{words.lead}</p>
      </header>

      {Object.entries(groups).map(([monthKey, items]) => (
        <section key={monthKey}>
          <h2>{formatMonthKey(monthKey, lang)}</h2>
          <div>
            {items.map((entry) => {
              // The entry in the page's language; English (marked) when it has no translation yet.
              const own = entryWords(entry.slug, lang)
              const english = !own && lang !== 'en'
              const title = withPublicNames(own?.[0] ?? entry.title)
              const description = withPublicNames(own?.[1] ?? entry.description)
              return (
                <article key={entry.id ?? entry.date + entry.title} id={entry.slug ?? undefined} lang={english ? 'en' : undefined}>
                  <time dateTime={entry.date}>{formatDay(entry.date)}</time>
                  <div>
                    <h3>{title}</h3>
                    <Text>{description}</Text>
                    {english && <p className="nw-en" lang={lang}>{words.inEnglish}</p>}
                    {entry.tags.length > 0 && (
                      <ul className="nw-tags" aria-label={words.tagsLabel} lang={lang}>
                        {entry.tags.map((tag) => (
                          <li key={tag} className="q-tag" data-c={isChangelogTag(tag) ? TAG_LOOK[tag].color : undefined}>{isChangelogTag(tag) ? TAG_WORDS[lang][tag] : tag}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ))}
    </div>
    </main>
    <CreamFooter lang={lang} brief />
    </>
  )
}
