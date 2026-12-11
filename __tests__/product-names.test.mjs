// The product-name band under the homepage hero (2026-12-11): one moving track only. A second,
// masked "lit" track with its own animation drifted apart from the first on phones, so every name
// was drawn twice; touch screens must not pause the band on a sticky :hover.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const tsx = read('app/(site)/_components/ai/ProductNames.tsx')
const css = read('app/(site)/site.css')

test('one animated track, no second lit copy', () => {
  assert.equal((tsx.match(/className="nw-track"/g) || []).length, 1)
  assert.equal((tsx.match(/nw-lane/g) || []).length, 1)
  assert.ok(!/nw-lit/.test(tsx) && !/nw-lit/.test(css), 'no nw-lit layer')
})

test('hover pauses the band only where there is a real hover', () => {
  assert.ok(!/\.nw-band:is\(:hover/.test(css), 'no unconditional :hover pause')
  assert.match(css, /@media \(hover:hover\)\{\.ad \.nw-band:hover \.nw-track\{animation-play-state:paused\}\}/)
  const hoverFx = css.slice(css.indexOf('@media (hover:hover){\n'))
  assert.ok(/\.nw-mono:hover/.test(hoverFx), 'name effects stay inside (hover:hover)')
})
