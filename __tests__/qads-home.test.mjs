// The first screen of Ads (/qads): the headline, one short sentence, the live composer, our own
// presenter in a frame, a strip of the models that render (owner 2026-12-09, cream since 2026-12-22).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const client = read('../app/qads/QadsGeneratorClient.tsx')
const home = read('../app/qads/QadsHome.tsx')
const css = read('../app/qads/qads.css')
const line = read('../lib/qads/model-line.ts')
const pricing = read('../lib/qads/pricing.ts')

test('only models we really send work to are named, and never the voice provider', () => {
  // every entry points at a model object of pricing.ts (or the writing model)
  const refs = [...line.matchAll(/slug: (HIGGSFIELD_MODELS|TIKTOKER_MODELS)\.(\w+)\.slug/g)]
  assert.ok(refs.length >= 6)
  for (const [, obj, key] of refs) {
    const block = pricing.slice(pricing.indexOf(`export const ${obj}`))
    assert.match(block, new RegExp(`\\n  ${key}: \\{\\n(\\s+//[^\\n]*\\n)*\\s+slug: '`), `${obj}.${key}`)
  }
  assert.match(line, /slug: 'claude'/)
  // the names match what the slugs are
  for (const [name, slugKey] of [['Seedance 2.5', 'video'], ['Wan 3.0', 'videoPreview'], ['Qwen Image 3 Edit', 'imageEdit']]) {
    assert.match(line, new RegExp(`slug: HIGGSFIELD_MODELS\\.${slugKey}\\.slug, name: '${name}'`))
  }
  assert.match(pricing, /slug: 'higgsfield\/seedance-2\.5-reference-to-video'/)
  assert.match(pricing, /slug: 'higgsfield\/wan-3\.0-reference-to-video'/)
  assert.match(pricing, /slug: 'alibaba\/qwen-image-3-edit'/)
  for (const f of [line, home, css]) assert.doesNotMatch(f, /eleven/i)
})

test('the hero: photo, headline, one sentence, the live composer, the strip', () => {
  const i = (s) => { const at = client.indexOf(s); assert.ok(at > 0, s); return at }
  const order = ['<div className="qh" data-mode={mode}>', '<QadsHeroPhoto locale={locale} />', '<header className="qz-hero">', '<QadsHeroSub locale={locale} mode={mode} />', 'className="qt-switch three"', "className={'qz-box' + (dragOver", '<QadsModelStrip locale={locale} />'].map(i)
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
  // the composer still prices Generate from the charging code
  assert.match(client, /computeGeneratorCost/)
  assert.match(client, /`\$\{cost\.totalCredits\} cr`/)
  // the photo is the LCP image, decoration for a screen reader, and light
  assert.match(home, /hero-character\.webp" alt=""/)
  assert.match(home, /fetchPriority="high"/)
  const size = statSync(new URL('../public/qads/home/hero-character.webp', import.meta.url)).size
  assert.ok(size > 10_000 && size < 400_000, `${size} bytes`)
})

test('the models strip stops off screen, on hover and with motion off', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.qh-models-track \{ animation: none; \}/)
  assert.match(css, /\[data-motion="off"\] \.qh-models-track \{ animation: none; \}/)
  assert.match(css, /\.qh-models:hover \.qh-models-track, \.qh-models\[data-still\] \.qh-models-track \{ animation-play-state: paused; \}/)
  assert.match(home, /data-still=\{onScreen \? undefined : ''\}/)
  // the copy of the strip is hidden from screen readers
  assert.match(home, /aria-hidden=\{copy > 0 \? true : undefined\}/)
})
