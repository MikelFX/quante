// quantecode.com/ (owner 2026-12-18, CLAUDE.md §13zx): the „Šablona vs. builder vs. Quante“ strip
// under the hero, and Qails marked as coming soon in the six-step walk.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const strip = read('app/(site)/_components/quante/CompareStrip.tsx')
const ov = read('app/(site)/_components/quante/QuanteOverview.tsx')
const journey = read('app/(site)/_components/quante/QuanteJourney.tsx')
const site = read('app/(site)/site.css')
const hrana = read('packages/ui/styles/hrana.css')
const modules = read('content/assetra/modules.ts')

test('compare strip sits right under the hero, before the self-repairing build, numbers from the code', () => {
  const hero = ov.indexOf('</InView>')
  const cmp = ov.indexOf('<CompareStrip')
  const br = ov.indexOf('<BuildRepair')
  assert.ok(hero > 0 && cmp > hero && br > cmp, 'hero → compare → build repair')
  assert.match(ov, /<CompareStrip locale=\{locale\} fixes=\{MAX_AUTO_FIX_ATTEMPTS\} exportCost=\{CREDIT_COSTS\.export\} \/>/)
})

test('compare strip: four languages, three columns, the owner’s three difference rows, no typed numbers', () => {
  const langs = ['cs', 'en', 'de', 'ru']
  for (const l of langs) assert.match(strip, new RegExp(`\\n  ${l}: \\{`), `${l} copy`)
  // the rows the owner asked for: self-repairing build, Qads, downloadable code — in every language
  assert.equal((strip.match(/\$\{fixes\}/g) || []).length, 4)
  assert.equal((strip.match(/\$\{exportCost\}/g) || []).length, 4)
  assert.equal((strip.match(/'Qads /g) || []).length, 4)
  // every row has exactly three cells and the Quante cell is always a yes
  const rows = [...strip.matchAll(/cells: (\[\[.*\]) \}/g)].map((m) => m[1])
  assert.equal(rows.length, 16)
  for (const r of rows) {
    const marks = [...r.matchAll(/\['(yes|part|no)'/g)].map((m) => m[1])
    assert.equal(marks.length, 3, r)
    assert.equal(marks[2], 'yes', r)
    assert.notEqual(marks[0], 'yes', r)
    assert.notEqual(marks[1], 'yes', r)
  }
  // no price or count typed into the copy
  assert.doesNotMatch(strip, /\b5×|\b5 kredit|\bup to 5\b/)
  // a real table: caption, column + row headers, the mark is read out too
  assert.match(strip, /<caption className="vh">/)
  assert.match(strip, /scope="col"/)
  assert.match(strip, /scope="row"/)
  assert.match(strip, /<i aria-hidden="true">/)
})

test('compare strip names no competitor', () => {
  assert.doesNotMatch(strip, /Shopify|Shoptet|Wix|Squarespace|WooCommerce|Webflow|Upgates|Lovable|Base44|v0\b/i)
})

test('compare strip: Quante column is a neutral plate, not green; phones stack the row name over three cells', () => {
  const css = site.slice(site.indexOf('.ad .q-cmp{'), site.indexOf('/* Mobile speed under a sample store'))
  assert.ok(css.length > 200)
  assert.doesNotMatch(css, /--go\b|--goText|--accText|--acc\b/)
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/)
  assert.match(css, /grid-column:1\/-1/)
  assert.match(hrana, /\.ad\.hr \.ad-q \.q-cmp-t \[data-q\] \{ background: var\(--gz-chip\)/)
})

test('Qails stays sixth and is marked coming soon: muted, dashed, tagged', () => {
  assert.match(modules, /slug: 'qails',[\s\S]{0,200}status: 'dev'/)
  assert.match(journey, /soon\?: string/)
  assert.match(journey, /data-soon=\{s\.soon \? '' : undefined\}/)
  assert.match(journey, /<em className="qj-soon">\{s\.soon\}<\/em>/)
  assert.match(ov, /soon: m\.status === 'dev' \? c\.dev : undefined/)
  for (const w of ["dev: 'Připravujeme'", "dev: 'Coming soon'", "dev: 'Demnächst'", "dev: 'Скоро'"]) assert.ok(ov.includes(w), w)
  assert.match(site, /\.ad \.qj-node\[data-soon\]\{opacity:\.62\}/)
  assert.match(site, /\.ad \.qj-node\[data-soon\] \.qj-dot\{border-style:dashed/)
  assert.match(site, /\.ad \.qj\[data-soon-last\] \.qj-line\{[^}]*repeating-linear-gradient/)
})
