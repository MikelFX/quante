// „Hrana“ in glass — the look of the AssetraDigital website and the Quante pages (owner 2026-12-10:
// direction C of https://claude.ai/artifact/9eLRmCV3aregJMiDFFeYRr, then „Udělej vše ze skla… růžové dej
// jen do věcí, kde mají kliknout nebo kouknout… realistický nádherný web“ and „Všechno realisticky
// lesklé, ale musí to být vážné“). CLAUDE.md §13zl.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const css = read('packages/ui/styles/hrana.css')
const body = css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Declarations of the rule that starts at `head` (a selector with its opening brace). */
function rule(head) {
  const at = body.indexOf(head)
  assert.ok(at >= 0, `rule not found: ${head}`)
  return body.slice(at + head.length, body.indexOf('}', at))
}
/** Text of an at-rule block, braces matched. */
function atBlock(head) {
  const at = body.indexOf(head)
  assert.ok(at >= 0, `block not found: ${head}`)
  let depth = 0
  for (let i = body.indexOf('{', at); i < body.length; i++) {
    if (body[i] === '{') depth++
    else if (body[i] === '}' && --depth === 0) return body.slice(at, i + 1)
  }
  throw new Error(`unclosed block: ${head}`)
}
const names = (text) => new Set([...text.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))

test('the site root wears Hrana: no liquid studio, grain, cursor or particle mode', () => {
  const site = read('app/(site)/layout.tsx')
  assert.match(site, /className="ad hr"/)
  assert.match(site, /import '@ad\/ui\/styles\/hrana\.css'/)
  assert.ok(site.indexOf('hrana.css') > site.indexOf('site.css'), 'Hrana loads after the site styles it overrides')
  for (const gone of ['LiquidStudio', 'Grain', 'PointerFx', 'ParticleMode', 'liquid.css']) assert.doesNotMatch(site, new RegExp(gone), gone)
})

test('headings on the site are plain text by default (metal only when asked for)', () => {
  const prim = read('packages/ui/components/primitives.tsx')
  assert.match(prim, /className = 'h2', liquid = false \}/)
  assert.match(prim, /highlight = \[\], liquid = false \}/)
  for (const f of ['app/(site)/_components/ai/sections.tsx', 'app/(site)/_components/home/sections.tsx']) assert.doesNotMatch(read(f), /LiquidHeading/, f)
})

test('every selector is scoped to .ad.hr and every keyframe is prefixed ad-', () => {
  for (const block of body.split('}')) {
    const sel = block.split('{')[0].trim()
    if (!sel || sel.startsWith('@') || /^(from|to|\d+%)/.test(sel) || !block.includes('{')) continue
    for (const part of sel.split(/,(?![^(]*\))/)) assert.match(part.trim(), /^((\[data-theme="light"\] |:root:not\(\[data-theme="light"\]\) )?\.ad\.hr\b|:where\(\.ad\.hr\) )/, part)
  }
  for (const k of body.matchAll(/@keyframes\s+([\w-]+)/g)) assert.match(k[1], /^ad-/)
})

test('the logo „Hrana“ is on the website and the Quante pages', () => {
  assert.match(read('packages/ui/components/primitives.tsx'), /<HranaLockup \/>/)
  assert.match(read('packages/ui/hrana.ts'), /HRANA_PATH = 'M58\.00,0\.00/)
  for (const f of ['QuanteHeader', 'QuanteFooter']) assert.match(read(`app/(site)/_components/quante/${f}.tsx`), /<HranaMark \/>/, f)
})

// One custom property that nothing defines makes the WHOLE declaration invalid at computed-value time: the bar
// once lost all of its glass to a single renamed token and only the backdrop blur was left.
test('every custom property the look reads is defined, and the light theme has every glass token', () => {
  const defined = new Set()
  for (const f of ['packages/ui/styles/hrana.css', 'packages/ui/styles/assetra.css', 'packages/ui/styles/app-tokens.css', 'app/(site)/site.css']) {
    const text = read(f)
    for (const n of names(text)) defined.add(n)
    for (const m of text.matchAll(/@property\s+(--[\w-]+)/g)) defined.add(m[1])
  }
  const inline = new Set(['--z']) // set per element in Object3D.tsx
  const missing = [...new Set([...body.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))].filter((n) => !defined.has(n) && !inline.has(n))
  assert.deepEqual(missing, [], 'used with no fallback and defined nowhere')

  const dark = names(rule('\n.ad.hr {'))
  const light = names(rule('\n[data-theme="light"] .ad.hr {'))
  const gz = [...dark].filter((n) => n.startsWith('--gz-'))
  assert.ok(gz.length > 40, 'the glass has its own token set')
  assert.deepEqual(gz.filter((n) => !light.has(n)), [], 'glass tokens with no light value')
})

test('the accent is --go, only for what a visitor should click or look at; the old accent is silver', () => {
  assert.match(rule('\n.ad.hr {'), /--go: #ff5ccb;/)
  assert.match(rule('\n[data-theme="light"] .ad.hr {'), /--go: #b3127a;/)
  assert.match(rule('\n.ad.hr .ad-q {'), /--go: #3fe3a2;/)
  assert.match(rule('\n[data-theme="light"] .ad.hr .ad-q {'), /--go: #0a7d55;/)
  // whatever the older stylesheets paint with --acc is polished silver, on the website and on the Quante pages
  for (const head of ['\n.ad.hr {', '\n.ad.hr .ad-q {', '\n[data-theme="light"] .ad.hr .ad-q {']) assert.match(rule(head), /--acc: var\(--ag\);[^}]*--accText: var\(--agText\);/, head)
  // the glass itself carries no brand colour
  for (const m of body.matchAll(/(--gz-[\w-]+):\s*([^;]+);/g)) assert.doesNotMatch(m[2], /var\(--(go|pix|goText)\)|#ff5ccb|#3fe3a2/, m[1])
})

test('a pane is glass: the host keeps the shadow, its ::before is cut, bends the backdrop and mirrors the light', () => {
  const host = rule('\n.ad.hr .glass:not(.nav), .ad.hr .btn.gl, .ad.hr :is(.hero > .w.hin, .mod-top .sh2) {')
  assert.match(host, /isolation: isolate;/)
  assert.match(host, /box-shadow: var\(--gz-shadow\);/)
  assert.match(host, /backdrop-filter: none !important;/, 'the host never filters: its pane does')
  const pane = rule('\n.ad.hr .glass:not(.nav)::before, .ad.hr .btn.gl::before, .ad.hr :is(.hero > .w.hin, .mod-top .sh2)::before {')
  assert.match(pane, /clip-path: polygon\(0 0, calc\(100% - var\(--c\)\) 0, 100% var\(--c\), 100% 100%, var\(--c\) 100%, 0 calc\(100% - var\(--c\)\)\);/)
  assert.match(pane, /backdrop-filter: var\(--gz-blur\);/)
  for (const layer of ['--hr-lt', '--hr-gt', '--gz-tint', '--gz-smoke']) assert.ok(pane.includes(`var(${layer})`), layer)
  assert.match(css, /@property --hr-e \{/)
})

test('the bar: its glass is its ::before, so the menu that opens from it can blur the page itself', () => {
  assert.match(rule('\n.ad.hr .nav {'), /background: none; -webkit-backdrop-filter: none; backdrop-filter: none;/)
  const glass = rule('\n.ad.hr .nav::before {')
  assert.match(glass, /backdrop-filter: blur\(22px\)/)
  assert.match(glass, /linear-gradient\(var\(--gz-bar\), var\(--gz-bar\)\)/)
  assert.match(rule('\n.ad.hr .menu {'), /backdrop-filter: blur\(/)
})

test('phones and touch: no live blur on the panes; words over words lie on opaque glass', () => {
  const touch = atBlock('@media (pointer: coarse), (max-width: 760px)')
  assert.match(touch, /\.ad\.hr \.glass:not\(\.nav\)::before, \.ad\.hr \.btn\.gl::before \{ -webkit-backdrop-filter: none; backdrop-filter: none; \}/)
  assert.match(touch, /--gz-smoke: var\(--gz-solid\);/)
  const opaque = touch.match(/\.ad\.hr \.glass:is\(([^)]*)\) \{ --gz-smoke: var\(--gz-opaque\); \}/)
  assert.ok(opaque, 'an opaque set on touch')
  for (const pane of ['.qg-panel', '.pm-p', '.sc', '.sat', '.fc']) assert.ok(opaque[1].split(', ').includes(pane), pane)
  // the notes over the sample stores are opaque everywhere: 5 % of a bright picture still ghosts through
  assert.match(body, /\.ad\.hr \.sat \{ --gz-smoke: var\(--gz-opaque\); \}/)
  assert.match(body, /\.ad\.hr \.fc \{ --gz-smoke: var\(--gz-opaque\); \}/)
  assert.match(atBlock('@media (prefers-reduced-transparency: reduce)'), /backdrop-filter: none;/)
  assert.match(atBlock('@media (pointer: coarse) {'), /font-size: max\(16px, 1em\)/, 'no zoom into a field on iOS')
})

test('smooth scrolling: on touch only the bar keeps a live blur; hidden floating pieces never blur', () => {
  // the page's light is fixed and the panes scroll over it, so every live blur on screen is recomputed in every frame
  const touch = atBlock('@media (pointer: coarse), (max-width: 760px)')
  assert.match(touch, /\.ad\.hr :is\(\.hero > \.w\.hin, \.mod-top \.sh2\)::before \{ -webkit-backdrop-filter: none; backdrop-filter: none; \}/, 'the hero slab')
  assert.match(touch, /\.ad\.hr \.nav::before \{ -webkit-backdrop-filter: blur\(14px\)/, 'the bar keeps a lighter blur')
  // the floating Qscan bar on the Quante pages (app/(site)/qscan-offer.css) lies over words: opaque, never a live blur
  const qso = read('app/(site)/qscan-offer.css').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(qso, /--qso-smoke: var\(--gz-opaque\)/)
  assert.doesNotMatch(qso, /backdrop-filter/)
})

test('pictures take the cut of their frame; the sample stores keep their shadow', () => {
  const ai = read('app/(site)/_components/ai/sections.tsx')
  assert.match(ai, /cx\('pr-ad glass'/)
  assert.match(ai, /className="pr-ad pr-sq glass"/)
  assert.match(body, /\.ad\.hr :is\(\.pr-chat, \.pr-float, \.pr-ad\) :is\(img, video\) \{[^}]*clip-path: polygon\(/)
  // the window is not clipped (it keeps its shadow): its bar and its body are
  assert.match(rule('\n.ad.hr .hw, .ad.hr .dev > .br {'), /overflow: visible; box-shadow: /)
  assert.match(body, /\.ad\.hr :is\(\.hw > \.hb, \.dev > \.br > \.bt\) \{ clip-path: polygon\(/)
  assert.match(body, /\.ad\.hr :is\(\.hw > \.hm, \.dev > \.br > \.sh\) \{ clip-path: polygon\(/)
})

test('a pointer light on the site, one sweep of light over the hero only', () => {
  assert.match(read('app/(site)/layout.tsx'), /<HranaLight \/>/)
  const light = read('app/(site)/_components/HranaLight.tsx')
  assert.match(light, /pointer: fine/)
  assert.match(light, /const LIT = '\.glass, /)
  assert.match(css, /animation: ad-hr-sweep [^;]*backwards;/, 'the hero sweep runs once')
})

test('the picture of the assistant on the homepage is the assistant in this look, and light', () => {
  assert.match(read('content/assetra/ai.ts'), /qgent-answer\.webp/)
  const file = new URL('../public/produkty/qgent-answer.webp', import.meta.url)
  const head = readFileSync(file).subarray(0, 12).toString('latin1')
  assert.equal(head.slice(0, 4) + head.slice(8), 'RIFFWEBP')
  assert.ok(statSync(file).size < 80_000, 'a small WebP')
})

test('the Quante pages show the offer once (their header has its own strip)', async () => {
  const { isSiteRoute } = await import('../lib/site-routes.ts')
  for (const p of ['/', '/quante', '/quante/qads', '/quante/pro-agentury', '/web-eshop']) assert.equal(isSiteRoute(p), true, p)
  for (const p of ['/dashboard', '/qads', '/english', '/start']) assert.equal(isSiteRoute(p), false, p)
})

test('the studio light inside every big card (owner 2026-12-12: „dal bych ho všude“)', () => {
  // the strip sits on every big pane — the cards with `.spot` and the store cards — behind the words
  assert.match(body, /\.ad\.hr :is\(\.glass\.spot, \.glass\.q-ls-card\)::after \{[^}]*display: block !important;[^}]*position: absolute; z-index: -1;/)
  assert.match(body, /\.ad\.hr :is\(\.glass\.spot, \.glass\.q-ls-card\):nth-child\(even\)::after \{/)
  // it was born from a link that carried the section class `sec`; no element but a section may carry it now
  const stores = read('app/(site)/_components/quante/LiveStores.tsx')
  assert.doesNotMatch(stores, /q-ls-go sec/)
  assert.match(stores, /q-ls-go alt/)
})

// Owner 2026-12-16: the light Quante pages must look like the light assetradigital.agency — the plain-glass
// rules of the third Quante review (no cut, no mirrored strip light) apply to the dark theme only.
test('Quante panes drop the cut only in the dark theme', () => {
  const plain = body.match(/^(.*)\.ad\.hr \.ad-q :is\(\.glass, \.btn, \.q-hp\):not\(\.nav\):not\(\.hr-edge\) \{ --c: 0px/m)
  assert.ok(plain, 'the plain-glass rule exists')
  assert.equal(plain[1], ':root:not([data-theme="light"]) ')
  for (const sel of ['.ad.hr .ad-q .nav::before {', '.ad.hr .ad-q .hero .q-hp { --c: 0px']) {
    assert.ok(body.includes(':root:not([data-theme="light"]) ' + sel), sel)
  }
  assert.match(body, /\[data-theme="light"\] \.ad\.hr \.pz-bar-in \{[^}]*var\(--gz-solid\)/)
})
