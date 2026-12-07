// The liquid look on every AssetraDigital + Quante surface (owner 2026-12-07: „takhle tu rtuť…
// předělat celý quante a assetra“): packages/ui/liquid + packages/ui/styles/liquid.css.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const css = read('packages/ui/styles/liquid.css')

test('the stylesheet stays in its scope and paints only with tokens', () => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const rule of body.split('}')) {
    const sel = rule.split('{')[0].trim()
    if (!sel || sel.startsWith('@') || /^(from|to|\d+%)/.test(sel)) continue
    for (const s of sel.split(',').map((x) => x.trim().replace(/^@media[^{]*/, ''))) {
      if (!s) continue
      assert.match(s, /^(html\[data-brand|html\[data-qlq\] \.lq|\.lq|\.ad\.lq|\.ad-app\.lq|\.ad\.ad-app\.lq|\[data-theme="light"\] \.ad\.lq)/, s)
    }
  }
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(\s*\d/i, 'colours are tokens')
  assert.doesNotMatch(body, /@keyframes (?!ad-)/)
})

test('AssetraDigital has its own metal and studio in both themes, Quante keeps the mint defaults', () => {
  const tokens = ['sky', 'low', 'glow', 'ground', 'deep', 'rim', 'tint', 'cool', 'shade', 'halo'].map((k) => `--q-merc-${k}`)
    .concat(['a', 'b', 'c', 'ray', 'glass', 'milk', 'ink'].map((k) => `--q-studio-${k}`))
  const dark = css.match(/html\[data-brand="ad"\] \{([^}]*)\}/)[1]
  const light = css.match(/html\[data-brand="ad"\]\[data-theme="light"\] \{([^}]*)\}/)[1]
  for (const t of tokens) {
    assert.match(dark, new RegExp(t + ':'), 'dark ' + t)
    assert.match(light, new RegExp(t + ':'), 'light ' + t)
  }
  assert.doesNotMatch(css, /data-brand="q"/, 'Quante = the defaults of app-tokens.css')
})

test('the brand is set before the first paint: website pages magenta, quantecode.com and the app mint', async () => {
  const layout = read('app/layout.tsx')
  assert.match(layout, /__html: BRAND_SCRIPT/)
  // the script as the root layout sends it: SITE_PATHS from lib/domains.ts spliced into the template
  const sitePaths = read('lib/domains.ts').match(/export const SITE_PATHS = \[([\s\S]*?)\] as const/)[1]
  const list = JSON.stringify(sitePaths.match(/'[^']*'/g).map((x) => x.slice(1, -1)))
  const tpl = read('lib/lang-script.ts').match(/export const BRAND_SCRIPT =([\s\S]*?)\n\n|export const BRAND_SCRIPT =([\s\S]*)$/)
  const BRAND_SCRIPT = new Function('list', 'SITE_PATHS', 'return ' + (tpl[1] ?? tpl[2]).trim())((l) => JSON.stringify(l), JSON.parse(list))
  const run = (host, path) => {
    const d = { dataset: {} }
    new Function('location', 'document', BRAND_SCRIPT)({ pathname: path, hostname: host }, { documentElement: d })
    return d.dataset.brand
  }
  assert.equal(run('assetradigital.agency', '/'), 'ad')
  assert.equal(run('assetradigital.agency', '/kapsa'), 'ad')
  assert.equal(run('quantecode.com', '/'), 'q')
  assert.equal(run('quantecode.com', '/quante/qads'), 'q')
  assert.equal(run('quantecode.com', '/dashboard'), 'q')
  assert.equal(run('localhost', '/quante'), 'q')
})

test('the website, the Quante pages and the app wear it; the Studio does not', () => {
  const site = read('app/(site)/layout.tsx')
  assert.match(site, /`ad lq \$\{liquidFontVars\}`/)
  assert.match(site, /<LiquidStudio \/>/)
  assert.match(site, /<ParticleMode mode="app" \/>/, 'the studio replaces the dot grid')
  assert.match(read('app/(site)/(web)/layout.tsx'), /<LiquidBrand brand="ad" \/>/)
  assert.match(read('app/(site)/(quante)/layout.tsx'), /<LiquidBrand brand="q" \/>/)
  const shell = read('app/(app)/AppShell.tsx')
  assert.match(shell, /isStudio \? 'ad ad-app' : `ad ad-app lq/)
  assert.match(shell, /\{!isStudio && <LiquidStudio \/>\}/)
  const prim = read('packages/ui/components/primitives.tsx')
  assert.match(prim, /<LiquidHeading as=\{Tag\}/, 'section titles are metal')
  assert.match(prim, /<LiquidChars text=\{text\} highlight=\{highlight\} \/>/, 'the hero headline is metal, highlights tinted')
  for (const p of ['dashboard', 'billing', 'settings', 'marketplace']) assert.match(read(`app/(app)/${p}/page.tsx`), /<LiquidHeading as="h1"/, p)
})

test('a liquid heading is real text, set in the static cut the metal is cut from', () => {
  const h = read('packages/ui/liquid/LiquidHeading.tsx')
  assert.match(h, /data-liquid=""/)
  assert.match(css, /\.lq \.qlq \[data-liquid\] \{ font-family: var\(--font-qads-cond\)/)
  assert.match(css, /\.lq \{ overflow-x: clip; \}/, 'the canvas around a heading never widens the page')
  assert.match(css, /@media \(forced-colors: active\)/)
  assert.match(css, /prefers-reduced-transparency/)
  assert.match(read('packages/ui/liquid/fonts.ts'), /qads-cond\.woff2/)
})
