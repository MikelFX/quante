// Data labels on /docthink and /kapsa (content/assetra/data-labels.ts): every label answers the same five
// questions, says on which date it was checked against the app's code, carries no company data and no
// promise the apps don't keep, and both product pages show it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const { docThinkData, kapsaData, DATA_LABEL_KEYS, checkedLabel } = await import(new URL('content/assetra/data-labels.ts', ROOT).href)

const labels = [docThinkData, kapsaData]

test('every label answers the five questions in the same order', () => {
  for (const l of labels) {
    assert.deepEqual(l.rows.map((r) => r.key), DATA_LABEL_KEYS, l.product)
    for (const r of l.rows) {
      assert.ok(r.q && r.a && r.text.length > 40, `${l.product} ${r.key}`)
      assert.ok(r.a.length <= 40, `${l.product} ${r.key}: the short answer stays short`)
    }
    assert.match(l.checked, /^\d{4}-\d{2}-\d{2}$/)
  }
  assert.equal(checkedLabel('2026-12-14'), '14. 12. 2026')
})

test('no company data, no invented promises', () => {
  const copy = JSON.stringify(labels)
  assert.doesNotMatch(copy, /s\.r\.o|IČO|DIČ/)
  // DocThink's „Smazat ze serveru“ (docmodelfinal PR #6, DELETE /api/docguard/unlock) erases the server copy at once
  const erase = docThinkData.rows.find((r) => r.key === 'erase')
  assert.match(erase.text, /Smazat ze serveru/)
  // the retention numbers are the ones in the apps' code (DocThink TTL 30 days, share 7; Kapsa keeps 60 messages)
  assert.match(JSON.stringify(docThinkData), /30 dní/)
  assert.match(JSON.stringify(docThinkData), /7 dní/)
  assert.match(JSON.stringify(kapsaData), /60 zpráv/)
  // both name the AI provider that receives the data
  for (const l of labels) assert.match(l.rows.find((r) => r.key === 'ai').text, /Anthropic/)
})

test('both product pages show their label', () => {
  assert.match(read('app/(site)/(web)/l/[lang]/docthink/page.tsx'), /<DataLabelSection label=\{L\(docThinkData\)\}/)
  assert.match(read('app/(site)/(web)/l/[lang]/kapsa/page.tsx'), /<DataLabelSection label=\{L\(kapsaData\)\}/)
  const comp = read('app/(site)/_components/DataLabel.tsx')
  assert.match(comp, /export function DataLabelCard/)
  assert.match(comp, /<dl /)
})

test('styles stay under .ad.hr and use tokens only', () => {
  const css = read('packages/ui/styles/paper.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = css.match(/[^{}]*\.dl-[^{}]*\{[^{}]*\}/g) ?? []
  assert.ok(rules.length > 5)
  for (const r of rules) {
    for (const sel of r.slice(0, r.indexOf('{')).split(',')) if (sel.includes('.dl-')) assert.match(sel.trim(), /\.ad\.hr /, sel)
    assert.doesNotMatch(r, /#[0-9a-f]{3,8}\b|rgba?\(/i, r)
  }
})
