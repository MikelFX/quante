// Writes the SQL that puts the English of every reviewed changelog entry (content/changelog) into
// changelog_entries: one statement per line (the Supabase editor on a phone breaks long multi-line
// statements), an upsert by slug, safe to run twice. Existing rows keep their id, created_at and
// published flag; new ones are inserted oldest first, each with its own created_at (one run is
// one transaction, where now() is the same for every row), so entries of one day keep the file's order.
// The page shows a rewritten entry without the SQL (its words come from the repo); only new entries need it.
// Usage: node scripts/changelog-sql.mjs [--since YYYY-MM-DD] > changelog.sql
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(/\.\w+$/.test(base) ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) return nextResolve(specifier + '.ts', context)
    return nextResolve(specifier, context)
  },
})
const { CHANGELOG } = await import('../content/changelog/index.ts')

const i = process.argv.indexOf('--since')
const since = i > 0 ? process.argv[i + 1] : '0000-00-00'

/** A Postgres string literal; newlines as \n inside an E'' string so each statement stays on one line. */
export const lit = (s) => `E'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')}'`

export function statement(e) {
  const [title, description] = e.words.en
  const tags = `array[${e.tags.map((t) => `'${t}'`).join(', ')}]::text[]`
  return `insert into changelog_entries (date, title, description, tags, slug, published, created_at) values ('${e.date}', ${lit(title)}, ${lit(description)}, ${tags}, '${e.slug}', true, clock_timestamp()) on conflict (slug) do update set date = excluded.date, title = excluded.title, description = excluded.description, tags = excluded.tags;`
}

const rows = [...CHANGELOG].filter((e) => e.date >= since).reverse()
const sql = rows.map(statement).join('\n')
console.log(sql)
// The Supabase editor on a phone cuts a paste at 20 000 characters, in the middle of a text (2026-12-23).
if (sql.length > 20_000) console.error(`${sql.length} characters: too long for one paste on a phone, use --since`)
