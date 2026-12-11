// The product-name band under the homepage hero (2026-12-11): the base track and the masked "lit"
// copy run their own animations and drifted apart on phones (every name drawn twice), so BandSync
// keeps the lit copy on the base clock; touch screens must not pause the band on a sticky :hover.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const tsx = read('app/(site)/_components/ai/ProductNames.tsx')
const css = read('app/(site)/site.css')

const sync = read('app/(site)/_components/ai/BandSync.tsx')

test('the lit copy follows the base track', () => {
  assert.match(tsx, /nw-lane nw-lit/)
  assert.match(tsx, /<BandSync \/>/)
  assert.match(sync, /^'use client'/)
  // base = first track, lit = second; the lit one gets the base one's time
  assert.match(sync, /tracks\[0\]\.getAnimations\(\)\[0\]/)
  assert.match(sync, /b\.currentTime = ta/)
  assert.match(sync, /IntersectionObserver/)
  assert.match(sync, /clearInterval/)
})

test('hover pauses the band only where there is a real hover', () => {
  assert.ok(!/\.nw-band:is\(:hover/.test(css), 'no unconditional :hover pause')
  assert.match(css, /@media \(hover:hover\)\{\.ad \.nw-band:hover \.nw-track\{animation-play-state:paused\}\}/)
  const hoverFx = css.slice(css.indexOf('@media (hover:hover){\n'))
  assert.ok(/\.nw-mono:hover/.test(hoverFx), 'name effects stay inside (hover:hover)')
})
