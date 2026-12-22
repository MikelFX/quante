// Entries live in the changelog_entries table (managed from /admin).
// Falls back to content/changelog.json ONLY if the query succeeds but the table is empty.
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
import fallbackEntries from '@/content/changelog.json'
import { TAG_LOOK, isChangelogTag } from '@/lib/changelog'
import { buildMetadata } from '@/lib/seo'
import { Bag } from '@/components/cream/Bag'
import { ChangelogLiveRefresh } from './ChangelogLiveRefresh'
import './changelog.css'

export const dynamic = 'force-dynamic'

export const metadata = buildMetadata({
  title: 'What’s new',
  description: 'What changed in the AssetraDigital tools, newest first: new things, fixes and what got better.',
  path: '/changelog',
})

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

function formatMonthKey(key: string) {
  const [year, month] = key.split('-')
  return new Date(Number(year), Number(month) - 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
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

export default async function ChangelogPage() {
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
    entries = fallbackEntries as Entry[]
    source = 'fallback-error'
  } else if (!data || data.length === 0) {
    entries = fallbackEntries as Entry[]
    source = 'fallback-empty'
  } else {
    entries = data as Entry[]
    source = 'db'
  }

  const groups = groupByMonth(entries)
  const showDbWarning = queryFailed && process.env.NODE_ENV !== 'production'

  return (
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
        <h1 className="q-h1">What’s <em>new</em></h1>
        <p>Everything that changed in the tools, newest first.</p>
      </header>

      {Object.entries(groups).map(([monthKey, items]) => (
        <section key={monthKey}>
          <h2>{formatMonthKey(monthKey)}</h2>
          <div>
            {items.map((entry) => (
              <article key={entry.id ?? entry.date + entry.title} id={entry.slug ?? undefined}>
                <time dateTime={entry.date}>{formatDay(entry.date)}</time>
                <div>
                  <h3>{entry.title}</h3>
                  <Text>{entry.description}</Text>
                  {entry.tags.length > 0 && (
                    <ul className="nw-tags" aria-label="Kind of change">
                      {entry.tags.map((tag) => (
                        <li key={tag} className="q-tag" data-c={isChangelogTag(tag) ? TAG_LOOK[tag].color : undefined}>{isChangelogTag(tag) ? TAG_LOOK[tag].word : tag}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
