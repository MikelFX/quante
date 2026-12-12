// /qads homepage hero (owner 2026-12-09, layout after lucin.ai): our own character photo behind the
// headline, the real models named under it, the live composer on the photo, a strip of models.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const client = read('../app/qads/QadsGeneratorClient.tsx')
const home = read('../app/qads/QadsHome.tsx')
const css = read('../app/qads/qads-home.css')
const line = read('../lib/qads/model-line.ts')
const pricing = read('../lib/qads/pricing.ts')

test('only models Qads really sends are named, and never the voice provider', () => {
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
  // the subtitle names only models from the line
  const headline = line.match(/QADS_MODEL_HEADLINE = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1))
  for (const n of headline) assert.ok(line.includes(`name: '${n}`), n)
  for (const f of [line, home, css]) assert.doesNotMatch(f, /eleven/i)
})

test('the hero: photo behind, headline + models, the live composer, the strip', () => {
  const i = (s) => { const at = client.indexOf(s); assert.ok(at > 0, s); return at }
  assert.ok(i('<div className="qh" data-mode={mode}>') < i('<QadsHeroPhoto locale={locale} />'))
  assert.ok(i('<QadsHeroPhoto locale={locale} />') < i('<header className="qz-hero">'))
  assert.ok(i('<QadsHeroSub locale={locale} />') < i('className="qt-switch three"'))
  assert.ok(i('className="qt-switch three"') < i('className={\'qz-box glass hr-edge spot\''))
  assert.ok(i('className={\'qz-box glass hr-edge spot\'') < i('<QadsModelStrip locale={locale} />'))
  // the composer still prices Generate from the charging code
  assert.match(client, /computeGeneratorCost/)
  assert.match(client, /`\$\{cost\.totalCredits\} cr`/)
  // the photo is decoration, the LCP image, and exists in every size the page asks for
  assert.match(home, /<div className="qh-photo">/)
  assert.match(home, /hero-character\.webp" alt=""/)
  assert.match(home, /fetchPriority="high"/)
  for (const f of ['hero-character.webp']) {
    assert.match(home, new RegExp(`/qads/home/${f.replace('.', '\\.')}`))
    const size = statSync(new URL(`../public/qads/home/${f}`, import.meta.url)).size
    assert.ok(size > 10_000 && size < 400_000, `${f}: ${size} bytes`)
  }
})

test('the stylesheet is scoped, uses tokens only and goes quiet with motion off', () => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const sel of body.split('}').map((r) => r.split('{')[0].trim()).filter(Boolean)) {
    if (/^@|^(from|to|\d+%)/.test(sel)) continue
    for (const one of sel.split(',')) assert.match(one.trim(), /(^|\s)\.qz[.\s]|^\[data-motion="off"\] \.qz /, one)
  }
  for (const m of body.matchAll(/@keyframes ([\w-]+)/g)) assert.match(m[1], /^ad-/)
  // no colour literals except the masks' black (alpha only)
  assert.doesNotMatch(body.replace(/mask-image:[^;]+;/g, ''), /#[0-9a-f]{3,8}\b|rgba?\(\d/i)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.qh-models-track \{ animation: none; \}/)
  assert.match(css, /\[data-motion="off"\] \.qz \.qh-models-track \{ animation: none; \}/)
  // the strip stops off screen (OffscreenPause rule) and on hover
  assert.match(css, /\.qh-models\[data-still\] \.qh-models-track \{ animation-play-state: paused; \}/)
  assert.match(home, /data-still=\{onScreen \? undefined : ''\}/)
  // the copy of the strip is hidden from screen readers
  assert.match(home, /aria-hidden=\{copy > 0 \? true : undefined\}/)
})
