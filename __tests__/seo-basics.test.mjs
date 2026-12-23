// SEO after the cream website (audit 2026-12-22): what search engines get from the public pages.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('a tool that has a page on the website is not indexed on quantecode.com, and not in its sitemap', () => {
  const sm = read('app/sitemap.ts')
  for (const [tool, twin] of [['qgent', 'audit'], ['qads', 'ads'], ['qbox', 'sandbox']]) {
    assert.match(read(`app/${tool}/page.tsx`), /robots: 'noindex-follow'/, tool)
    assert.doesNotMatch(sm, new RegExp(`path: '/${tool}'`), tool)
    assert.match(sm, new RegExp(`path: '/${twin}'`), twin)
  }
  assert.match(read('lib/seo.ts'), /'noindex-follow'\s*\n?\s*\? \{ index: false, follow: true \}/)
})

test('the page language before scripts is English, like the homepage', () => {
  assert.match(read('app/layout.tsx'), /<html\s+lang="en"/)
})

test('only the latin files of the two faces are preloaded', () => {
  const f = read('packages/ui/fonts.ts')
  assert.match(f, /Newsreader\(\{ subsets: \['latin'\],/)
  assert.match(f, /Hanken_Grotesk\(\{ subsets: \['latin'\],/)
})

test('the hero phone is fetched first', () => {
  assert.match(read('app/(home)/_components/Phone.tsx'), /fetchPriority=\{priority \? 'high' : undefined\}/)
})

test('every page with its own share card has the file', () => {
  for (const card of ['custom', 'web-eshop', 'import']) assert.ok(existsSync(new URL(`../public/home/og-${card}.jpg`, import.meta.url)), card)
  assert.match(read('app/(site)/(web)/l/[lang]/custom/page.tsx'), /siteOgCard\('custom'/)
  assert.match(read('app/(site)/(web)/l/[lang]/web-eshop/page.tsx'), /siteOgCard\('web-eshop'/)
  assert.match(read('app/qscan/page.tsx'), /og-import\.jpg/)
})

test('one site name for Google: AssetraDigital', () => {
  assert.match(read('lib/agents/jsonld.ts'), /'@type': 'WebSite'[^\n]*name: 'AssetraDigital'/)
})

test('the homepage title says what people search for, without a dash', () => {
  const p = read('app/(home)/l/[lang]/page.tsx')
  const full = /full: '([^']+)'/.exec(p)[1]
  assert.ok(full.length <= 60, full)
  assert.match(full, /store builder/)
  assert.doesNotMatch(full + /description: '([^']+)'/.exec(p)[1], /—/)
})
