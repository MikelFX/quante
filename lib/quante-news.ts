// The three newest changelog entries for the Quante overview (CLAUDE.md §13zv). Owner 2026-12-16:
// customer references don't exist yet, the changelog does — show on the homepage that the product
// lives and grows. Read from the same table as /changelog (changelog_entries, published only),
// never typed into the page. Czech text comes from the optional title_cs / summary_cs columns
// (supabase/migration-changelog-cs.sql); an entry without them shows its English words, marked
// lang="en".
import { supabaseAdmin } from '@/lib/supabase/admin'

export interface NewsRow {
  date: string
  title: string
  description: string
  slug?: string | null
  title_cs?: string | null
  summary_cs?: string | null
}

export interface NewsItem {
  date: string
  title: string
  summary: string
  slug: string | null
  /** the language the words are in (Czech pages fall back to English) */
  lang: 'cs' | 'en'
}

export const NEWS_COUNT = 3
const SUMMARY_MAX = 190

/** The first paragraph of an entry (its bullets and fine print stay on /changelog), cut at a word. */
export function summaryOf(description: string, max = SUMMARY_MAX): string {
  const first = (description ?? '').split(/\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('•')) ?? ''
  if (first.length <= max) return first
  const cut = first.slice(0, max)
  const at = cut.lastIndexOf(' ')
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:–-]+$/, '')}…`
}

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Rows (newest first) → what the overview shows, in the page's language where we have it. */
export function newsItems(rows: readonly NewsRow[], locale: 'cs' | 'en' | 'de' | 'ru', n = NEWS_COUNT): NewsItem[] {
  const out: NewsItem[] = []
  for (const r of rows) {
    const title = clean(r.title)
    if (!title || !/^\d{4}-\d{2}-\d{2}/.test(clean(r.date))) continue
    const cs = locale === 'cs' && clean(r.title_cs) ? { title: clean(r.title_cs), summary: clean(r.summary_cs) || '' } : null
    out.push({
      date: clean(r.date).slice(0, 10),
      title: cs ? cs.title : title,
      summary: cs ? (cs.summary ? summaryOf(cs.summary, 320) : '') : summaryOf(r.description),
      slug: clean(r.slug) || null,
      lang: cs ? 'cs' : 'en',
    })
    if (out.length >= n) break
  }
  return out
}

/** Never throws: no table, no Czech columns or no database = fewer or no items (the section hides). */
export async function loadQuanteNews(locale: 'cs' | 'en' | 'de' | 'ru'): Promise<NewsItem[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return []
  const query = (cols: string) =>
    supabaseAdmin
      .from('changelog_entries')
      .select(cols)
      .eq('published', true)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(NEWS_COUNT)
      .abortSignal(AbortSignal.timeout(5000))
  try {
    let res = await query('date, title, description, slug, title_cs, summary_cs')
    // before migration-changelog-cs.sql the Czech columns are unknown: read the English ones
    if (res.error) res = await query('date, title, description, slug')
    if (res.error || !Array.isArray(res.data)) {
      if (res.error) console.warn('[quante-news] changelog query failed:', res.error.message)
      return []
    }
    return newsItems(res.data as unknown as NewsRow[], locale)
  } catch (e) {
    console.warn('[quante-news] changelog read failed:', e instanceof Error ? e.message : e)
    return []
  }
}
