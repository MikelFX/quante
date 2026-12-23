// What a machine reader (AI search, crawlers, reader modes) gets from both websites (owner 2026-12-18,
// CLAUDE.md §13zy): a price is its value once (not „9,990123456789…“), decorative copies of a
// marquee are not page text, hidden decorative strips are not rendered at all, sample pictures and
// store screenshots carry alt texts, and og:locale follows the picked language.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

test('SlotNumber: a price is plain text, its value once', () => {
  // the rolling digits went with the paper look (2026-12-22)
  const src = read('packages/ui/components/blocks.tsx')
  const fn = src.slice(src.indexOf('export function SlotNumber'), src.indexOf('export interface TimelineStep'))
  assert.match(fn, /return <>\{value\.replace\(/)
  assert.doesNotMatch(fn, /0123456789|aria-hidden|<span/)
  assert.match(read('packages/ui/styles/assetra.css'), /\.ad \[data-echo\]::before\{content:attr\(data-echo\)\}/)
})

test('no other digit strip is page text anywhere in the site, the tool pages or the app', async () => {
  const { readdirSync, statSync } = await import('node:fs')
  const bad = []
  const walk = (dir) => {
    for (const f of readdirSync(new URL(dir, ROOT))) {
      const p = dir + f
      if (statSync(new URL(p, ROOT)).isDirectory()) walk(p + '/')
      else if (p.endsWith('.tsx') && />\s*0123456789\s*</.test(read(p))) bad.push(p)
    }
  }
  for (const d of ['app/', 'components/', 'packages/ui/']) walk(d)
  assert.deepEqual(bad, [])
})

test('product names: one still row, every product once', () => {
  // 2026-12-21 (owner): one row of seven names instead of a looped band, so no copies at all.
  const src = read('app/(site)/_components/ai/ProductNames.tsx')
  assert.doesNotMatch(src, /RUNS|nw-dup|nw-lit|BandSync/)
  assert.match(src, /items\.map\(\(p\) =>/)
  assert.match(src, /data-echo=\{c\.t\}/, 'the decorative code lines are not text')
})

test('decorative strips are not rendered on the public pages', () => {
  for (const p of [
    'app/(site)/_components/home/sections.tsx',
    'app/(site)/_components/ai/sections.tsx',
    'components/cream/Nav.tsx',
    'components/cream/Footer.tsx',
  ]) assert.doesNotMatch(read(p), /<BinaryStrip|<Tapes/, p)
})

test('sample stores carry alt texts, the layers of a drawn phone stay silent', () => {
  const st = read('app/(home)/_components/Stores.tsx')
  assert.match(st, /t\('Sample store \{name\} running on a phone'\)/)
  assert.match(st, /t\('A hand-thrown mug from the sample store'\)/)
  assert.doesNotMatch(read('app/(home)/_components/Phone.tsx'), /<Image(?![^>]*\balt=)/, 'every picture says what it is, or that it is decoration')
})

test('og:locale follows the picked language, with the other three as alternates', async () => {
  const { OG_LOCALE, SITE_LANGS } = await import('../lib/site-lang.ts')
  assert.deepEqual(OG_LOCALE, { cs: 'cs_CZ', en: 'en_US', de: 'de_DE', ru: 'ru_RU' })
  assert.equal(SITE_LANGS[0], 'cs', 'Czech is the default')
  const seo = read('app/(site)/_components/seo.ts')
  assert.match(seo, /locale: OG_LOCALE\[lang\], alternateLocale: SITE_LANGS\.filter\(\(l\) => l !== lang\)/)
  // the cream pages too: their own language, the other three as alternates
  assert.match(read('app/(home)/metadata.ts'), /locale: OG_LOCALE\[lang\]/)
})
