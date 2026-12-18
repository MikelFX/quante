// What a machine reader (AI search, crawlers, reader modes) gets from both websites (owner 2026-12-18,
// CLAUDE.md §13zx): a price is its value once — not „9,990123456789…“ —, decorative copies of a
// marquee are not page text, hidden decorative strips are not rendered at all, sample pictures and
// store screenshots carry alt texts, and og:locale follows the picked language.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

test('SlotNumber: the digit strip and separators are drawn by CSS, the value is text once', () => {
  const src = read('packages/ui/components/blocks.tsx')
  const fn = src.slice(src.indexOf('export function SlotNumber'), src.indexOf('export interface TimelineStep'))
  assert.match(fn, /<span className="vh">\{value\}<\/span>/)
  assert.match(fn, /data-echo="0123456789"/)
  assert.doesNotMatch(fn, />0123456789</, 'the digit strip must not be a text node')
  assert.match(fn, /data-echo=\{ch\}/, 'separators are drawn by CSS too')
  assert.doesNotMatch(fn, /aria-hidden="true">\{ch\}</)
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

test('product band: only the first run is text, the loop copies are drawn by CSS', () => {
  const src = read('app/(site)/_components/ai/ProductNames.tsx')
  assert.match(src, /art\(p\.font, p\.name, !real\)/)
  assert.match(src, /echo \? <span data-echo=\{word\} \/> : word/)
  assert.doesNotMatch(src, /return <>\{name\}/, 'every name goes through txt()')
  assert.match(src, /data-echo=\{c\.t\}/, 'the decorative code lines are not text either')
  // the lit copy that BandSync keeps in step stays (owner: keep the light-up on iPhone)
  assert.match(src, /nw-lane nw-lit/)
  assert.match(src, /<BandSync \/>/)
})

test('decorative strips the Hrana look hides are not rendered on the websites', () => {
  assert.match(read('packages/ui/styles/hrana.css'), /\.ad\.hr \.bin, \.ad\.hr \.tapes/)
  for (const p of [
    'app/(site)/_components/home/sections.tsx',
    'app/(site)/_components/ai/sections.tsx',
    'app/(site)/_components/SiteFooter.tsx',
    'app/(site)/_components/quante/QuanteFooter.tsx',
  ]) {
    const src = read(p)
    assert.doesNotMatch(src, /<BinaryStrip|<Tapes/, p)
  }
})

test('sample store pictures and store screenshots carry alt texts', () => {
  const mv = read('app/(site)/_components/ModuleVisual.tsx')
  assert.match(mv, /<Art art=\{hero\} h=\{2\} className="mv-heroimg" alt=\{`\$\{brand\} · \$\{title\}`\} \/>/)
  assert.match(mv, /<Art art=\{p\.art\} h=\{p\.h\} alt=\{`\$\{brand\} · \$\{tx\(p\.n\)\}`\} \/>/)
  assert.equal((mv.match(/alt=\{`HLÍNA · \$\{tx\('Hrnek Mlha'\)\}`\}/g) || []).length, 3)
  const ls = read('app/(site)/_components/quante/LiveStores.tsx')
  assert.match(ls, /alt=\{c\.shot\(s\.name\) \+ scoreNote\(s\.id, c\.speed\)\}/)
  assert.match(ls, /typeof m\?\.score === 'number'/, 'the score comes from the measurement, never typed')
})

test('og:locale follows the picked language, with the other three as alternates', async () => {
  const { OG_LOCALE, SITE_LANGS } = await import('../lib/site-lang.ts')
  assert.deepEqual(OG_LOCALE, { cs: 'cs_CZ', en: 'en_US', de: 'de_DE', ru: 'ru_RU' })
  assert.equal(SITE_LANGS[0], 'cs', 'Czech is the default')
  const seo = read('app/(site)/_components/seo.ts')
  assert.equal((seo.match(/locale: OG_LOCALE\[lang\], alternateLocale: SITE_LANGS\.filter\(\(l\) => l !== lang\)/g) || []).length, 2)
})
