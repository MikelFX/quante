// „Naše produkty“ under the homepage hero. 2026-12-21 (owner: „jedna řada sedmi log (Quante, Qgent,
// Qads, El. Sklad, DocThink, Branka, Kapsa) bude působit klidněji a dražší“): one still row, each
// product one link, the hover scenes kept, only where a real pointer can hover.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const tsx = read('app/(site)/_components/ai/ProductNames.tsx')
const css = read('app/(site)/site.css')
const { aiProductNames } = await import('../content/assetra/ai.ts')

test('seven products in the owner\'s order', () => {
  assert.deepEqual(aiProductNames.items.map((p) => p.name), ['Quante', 'Qgent', 'Qads', 'El. Sklad', 'DocThink', 'BRANKA', 'Kapsa'])
  assert.equal(new Set(aiProductNames.items.map((p) => p.font)).size, 7, 'each its own face')
  assert.equal(new Set(aiProductNames.items.map((p) => p.href)).size, 7)
})

test('one still row: no loop, no copies, no lit track', () => {
  assert.doesNotMatch(tsx, /RUNS|nw-track|nw-dup|nw-lit|BandSync/)
  assert.ok(!existsSync(new URL('../app/(site)/_components/ai/BandSync.tsx', import.meta.url)))
  assert.match(tsx, /<ul className="nw-row">/)
  assert.doesNotMatch(css, /\.nw-track|\.nw-lit|\.nw-dup|ad-mq 76s/)
  assert.match(css, /\.ad \.nw-row\{display:flex;flex-wrap:wrap/)
})

test('hover scenes stay, only where there is a real hover', () => {
  const hoverFx = css.slice(css.indexOf('@media (hover:hover){\n'))
  for (const sel of ['.nw-mono:hover', '.nw-instrument:hover .nw-agent', '.nw-bricolage:hover', '.nw-fraunces:hover', '.nw-shoulders:hover', '.nw-cormorant:hover', '.nw-unbounded:hover']) {
    assert.ok(hoverFx.includes(sel), sel)
  }
  assert.match(css, /@keyframes ad-nw-agent/)
  assert.doesNotMatch(css, /nw-mail/)
})
