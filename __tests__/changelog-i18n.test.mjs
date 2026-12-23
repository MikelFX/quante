// What's new in the page's language + one vocabulary of names (owner 2026-12-23): every reviewed
// entry has en/cs/de/ru, no language carries a former product name, the SQL stays one statement per line.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const { CHANGELOG, PAGE_WORDS, TAG_WORDS, entryWords } = await import('../content/changelog/index.ts')
const { hasFormerName, withPublicNames } = await import('../lib/brand-names.ts')
const { CHANGELOG_TAGS } = await import('../lib/changelog.ts')
const { TOOL_PATHS } = await import('../lib/quante-lang.ts')
const LANGS = ['en', 'cs', 'de', 'ru']

test('every entry has all four languages with the same shape', () => {
  for (const e of CHANGELOG) {
    const lines = (d) => d.split('\n').filter((l) => l.startsWith('- ')).length
    for (const l of LANGS) {
      const w = e.words[l]
      assert.ok(w && w[0].trim() && w[1].trim(), `${e.slug} ${l}`)
      assert.equal(lines(w[1]), lines(e.words.en[1]), `${e.slug} ${l}: list lines`)
    }
  }
})

test('no former product name in any language, page words or tags', () => {
  for (const e of CHANGELOG) for (const l of LANGS) for (const t of e.words[l]) assert.ok(!hasFormerName(t), `${e.slug} ${l}: ${t.slice(0, 80)}`)
  for (const l of LANGS) for (const t of Object.values(PAGE_WORDS[l])) assert.ok(!hasFormerName(t))
  for (const l of LANGS) for (const t of Object.values(TAG_WORDS[l])) assert.ok(!hasFormerName(t))
})

test('rules for the words: no company data, no voice provider, no customer of El. Sklad', () => {
  const all = CHANGELOG.flatMap((e) => LANGS.flatMap((l) => e.words[l])).join('\n')
  for (const bad of [/s\.r\.o\./i, /IČO/, /Michal Svoboda/, /ElevenLabs/i, /IMCO/]) assert.ok(!bad.test(all), String(bad))
})

test('slugs unique, tags known, dates newest first, 23 Dec covered', () => {
  assert.equal(new Set(CHANGELOG.map((e) => e.slug)).size, CHANGELOG.length)
  for (const e of CHANGELOG) for (const t of e.tags) assert.ok(CHANGELOG_TAGS.includes(t), `${e.slug}: ${t}`)
  for (let i = 1; i < CHANGELOG.length; i++) assert.ok(CHANGELOG[i - 1].date >= CHANGELOG[i].date, CHANGELOG[i].slug)
  assert.equal(CHANGELOG[0].date, '2026-12-23')
  assert.equal(entryWords('no-such-entry', 'cs'), null)
})

test('withPublicNames replaces words, never addresses', () => {
  assert.equal(withPublicNames('Qads now talks'), 'Ads now talks')
  assert.equal(withPublicNames('QuanteCode and Quante'), 'AssetraDigital and AssetraDigital')
  assert.equal(withPublicNames('Open quantecode.com/qbox/mcp or /qads'), 'Open quantecode.com/qbox/mcp or /qads')
  assert.equal(withPublicNames('Qgent, Qscan, Qdit, Qbox'), 'Audit, Import, Edit, Sandbox')
})

test('the page follows the picked language and shows names through the safety net', () => {
  assert.ok(TOOL_PATHS.includes('/changelog'))
  const page = read('app/(news)/changelog/page.tsx')
  assert.match(page, /pickSiteLang/)
  assert.match(page, /withPublicNames/)
  assert.match(page, /langAlternates\('\/changelog'\)/)
  assert.match(read('app/(news)/changelog/rss.xml/route.ts'), /withPublicNames/)
  assert.match(read('lib/agents/site-deps.ts'), /withPublicNames\(r\.title\)/)
})

test('SQL: one statement per line, every entry once', () => {
  const sql = execFileSync(process.execPath, [new URL('../scripts/changelog-sql.mjs', import.meta.url).pathname], { encoding: 'utf8' })
  const lines = sql.split('\n').filter((l) => l.trim() && !l.startsWith('--'))
  assert.equal(lines.length, CHANGELOG.length)
  for (const l of lines) {
    assert.match(l, /^insert into changelog_entries .* on conflict \(slug\) do update .*;$/)
    assert.ok(!/;\s*insert /i.test(l), 'one statement')
  }
})
