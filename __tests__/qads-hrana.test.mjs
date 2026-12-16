// /qads in „Hrana“ glass (owner 2026-12-12: „teď do té samé grafiky UI uděláme i Qads“): the look of
// the Quante pages (packages/ui/styles/hrana.css) instead of the mercury and the studio of cubes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const client = read('../app/qads/QadsGeneratorClient.tsx')
const css = read('../app/qads/qads-hrana.css')
const body = css.replace(/\/\*[\s\S]*?\*\//g, '')
// a selector list split at its top-level commas (never inside :is(…))
const parts = (sel) => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = '' } else cur += ch } out.push(cur.trim()); return out.filter(Boolean) }

test('/qads is a Hrana page: studio + glass root, Quante green, the Quante bar, strip and footer', () => {
  assert.match(client, /<div className="ad hr qz-root" id="top" lang=\{locale\}>\n\s*<div className="ad-q hq qnt-public qp-dark qz qzh"/)
  // the glass stylesheet comes after the design system and the site styles, the Qads one last
  const at = (s) => { const i = client.indexOf(s); assert.ok(i >= 0, s); return i }
  assert.ok(at("import '@ad/ui/styles/assetra.css'") < at("import '@ad/ui/styles/hrana.css'"))
  assert.ok(at("import '../(site)/site.css'") < at("import '@ad/ui/styles/hrana.css'"))
  assert.ok(at("import '@ad/ui/styles/hrana.css'") < at("import './qads-hrana.css'"))
  for (const s of ['<HranaLight />', '<PromoBar locale={navLang} initial={isCreditPromoActive()} />', '<QuanteHeader locale={navLang} />', '<QuanteFooter locale={navLang} />']) at(s)
  // no mercury, no cubes on /qads
  for (const gone of ['QadsBackdrop', 'QadsGlassLight', 'LiquidStage', 'qads-liquid.css', 'data-liquid', 'SiteFooter']) assert.ok(!client.includes(gone), gone)
  assert.doesNotMatch(read('../app/qads/page.tsx'), /LIQUID_PROMISE_SCRIPT/)
  // the presenter of our own Qads ad stays the hero
  assert.match(client, /<QadsHeroPhoto locale=\{locale\} \/>/)
})

test('the big panes are glass; the composer is the one pane with the cut', () => {
  assert.match(client, /className=\{'qz-box glass hr-edge spot' \+/)
  assert.match(client, /className="qz-consent-box glass"/)
  assert.match(read('../app/qads/QadsShowcase.tsx'), /className=\{'qx-card glass spot' \+/)
  const results = read('../app/qads/QadsResults.tsx')
  assert.match(results, /<article className=\{'qr-card glass' \+/)
  assert.match(results, /className="qr-hist glass spot"/)
  assert.equal((read('../app/qads/QadsPlan.tsx').match(/className="qz-box glass qn"/g) || []).length, 2)
  assert.match(read('../app/qads/QadsTiktoker.tsx'), /className="qz-box glass qc"/)
  // the studio sheet's portal carries the glass tokens too
  const kit = read('../app/qads/QadsKit.tsx')
  assert.match(kit, /<div className="ad hr qy-root"><div className="ad-q hq qz qzh qy-layer">/)
  assert.match(kit, /className=\{'qy-sheet glass' \+/)
  assert.match(css, /\.ad\.hr\.qy-root \{ display: contents; \}/)
  // only the composer has the cut; hrana.css takes it from every other pane on the Quante pages
  assert.match(read('../packages/ui/styles/hrana.css'), /\.ad\.hr \.ad-q :is\(\.glass, \.btn, \.q-hp\):not\(\.nav\):not\(\.hr-edge\) \{ --c: 0px;/)
  assert.match(css, /\.ad\.hr \.qzh \.qz-box\.glass\.hr-edge \{ --c: 22px;/)
})

test('the stylesheet is scoped, keeps colour literals in its token blocks and reads only defined tokens', () => {
  const rules = body.split('}').map((r) => r.split('{')[0].trim()).filter(Boolean)
  for (const sel of rules) {
    if (/^@|^(from|to|\d+%)/.test(sel)) continue
    for (const one of parts(sel)) {
      assert.match(one, /^(\.ad\.hr (\.qz\.qzh|\.qzh)([.\s:[]|$)|\.ad\.hr\.(qz-root|qy-root)|\[data-theme="light"\] \.ad\.hr \.(qz\.qzh|qzh)[\s{]?|\[data-motion="off"\] \.ad\.hr \.qzh )/, one)
    }
  }
  for (const m of body.matchAll(/@keyframes ([\w-]+)/g)) assert.match(m[1], /^ad-/)
  // literals only in the two token blocks at the top (dark, light)
  const tokensEnd = body.indexOf('.ad.hr .qz.qzh::before')
  assert.ok(tokensEnd > 0)
  const rest = body.slice(tokensEnd).replace(/mask:[^;]+;/g, '')
  // (pure white and black only to lighten or darken a token, as hrana.css does: color-mix(…, #fff))
  assert.doesNotMatch(rest.replace(/#(fff|000)\b/g, ''), /#[0-9a-f]{3,8}\b/i)
  // (rgb() only as black/white light in the button and the switch's shadow, like hrana.css)
  for (const m of rest.matchAll(/rgb\((\d+) (\d+) (\d+)/g)) assert.ok(['0 0 0', '255 255 255'].includes(`${m[1]} ${m[2]} ${m[3]}`), m[0])
  // every token read is defined somewhere the page loads (an undefined one voids the whole declaration)
  const defs = [css, read('../packages/ui/styles/hrana.css'), read('../packages/ui/styles/hrana-app.css'), read('../packages/ui/styles/app-tokens.css'), read('../packages/ui/styles/assetra.css'), read('../app/globals.css')].join('\n')
  for (const [, name] of body.matchAll(/var\((--[\w-]+)/g)) {
    assert.ok(new RegExp(`${name}\\s*:`).test(defs), `${name} is read but never defined`)
  }
  // every --q-* the Qads panels paint with has a Hrana value in both themes — on `.hq`, shared with the app (hrana-app.css)
  const app = read('../packages/ui/styles/hrana-app.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const li = app.indexOf('[data-theme="light"] .ad.hr .hq {')
  const [dark, light] = [app.slice(0, li), app.slice(li, app.indexOf('}', li))]
  for (const t of ['--q-bg-rgb', '--q-ink-rgb', '--q-s1', '--q-s2', '--q-fg', '--q-fg2', '--q-fg3', '--q-line', '--q-line2', '--q-glass1', '--q-glass2', '--q-acc', '--q-acc-rgb', '--q-acc-text', '--q-acc-ink', '--q-studio-c', '--q-lq-bar']) {
    assert.match(dark, new RegExp(`${t}:`), `dark ${t}`)
    assert.match(light, new RegExp(`${t}:`), `light ${t}`)
  }
  assert.doesNotMatch(css, /eleven|seedance|\bwan\b|kling|runway/i)
})

test('smooth on phones: nothing widens or zooms the page, no live blur of our own on anything that scrolls', () => {
  assert.match(css, /\.ad\.hr\.qz-root, \.ad\.hr \.qz\.qzh \{ overflow-x: clip; touch-action: manipulation; \}/)
  // this stylesheet only ever switches a backdrop filter off; hrana.css drops it on the panes on touch
  for (const m of body.matchAll(/backdrop-filter:\s*([^;]+);/g)) assert.equal(m[1].trim(), 'none')
  assert.match(read('../packages/ui/styles/hrana.css'), /@media \(pointer: coarse\), \(max-width: 760px\) \{\n\s*\.ad\.hr \.glass:not\(\.nav\)::before, \.ad\.hr \.btn\.gl::before \{ -webkit-backdrop-filter: none; backdrop-filter: none; \}/)
  // (and text fields are 16 px on touch there, so iOS never zooms in)
  assert.match(read('../packages/ui/styles/hrana.css'), /@media \(pointer: coarse\) \{ \.ad\.hr input, \.ad\.hr textarea, \.ad\.hr select \{ font-size: max\(16px, 1em\); \} \}/)
  // cards rise in, never fade (a fading pane flashes clear before its blur arrives)
  assert.match(css, /\.qx-gal\.armed:not\(\.still\) \.qx-card:not\(\.in\) \{ opacity: 1; \}/)
  // motion off / reduced: the blinking pixel and the flash stop
  assert.match(css, /\[data-motion="off"\] \.ad\.hr \.qzh :is\(\.qz-word-px, \.qz-box\.flash, \.qh-cap-px\)/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n\s*\.ad\.hr \.qzh :is\(\.qz-word-px, \.qz-box\.flash, \.qh-cap-px\)/)
})

test('no Qads class or inline variable collides with the Hrana stylesheet', () => {
  // hrana.css hides `.cur` (the website cursor) and reads `--d` as the bevel of every pane: the picked
  // style card used to vanish (class `cur`) and the style cards lost their glass (inline `--d: 70ms`)
  const hidden = read('../packages/ui/styles/hrana.css').match(/([^{}]*)\{ display: none !important; \}/)[1]
  for (const f of ['QadsShowcase.tsx', 'QadsResults.tsx', 'QadsGeneratorClient.tsx', 'QadsHome.tsx', 'QadsCommunityWall.tsx', 'QadsKit.tsx', 'QadsTiktoker.tsx', 'QadsPlan.tsx']) {
    const src = read('../app/qads/' + f)
    for (const m of hidden.matchAll(/\.ad\.hr \.([a-z-]+)(?=[,\s]|$)/g)) {
      assert.ok(!new RegExp(`className=\\{?['"\`][^'"\`]*(?<![-\\w])${m[1]}(?![-\\w])`).test(src) && !src.includes(`' ${m[1]}'`), `${f} uses .${m[1]}`)
    }
    for (const v of ['--c', '--d', '--fn', '--mx', '--my']) assert.ok(!src.includes(`['${v}' as string]`), `${f} sets ${v} inline`)
  }
  assert.match(read('../app/qads/QadsShowcase.tsx'), /' qx-on'/)
})

test('the details: ticks, the photo caption, how it works, numbered sections, Czech words', () => {
  const home = read('../app/qads/QadsHome.tsx')
  for (const t of ['qh-cap', 'qh-how', 'qh-steps', 'qh-models-h']) assert.ok(home.includes(`className="${t}"`), t)
  assert.ok(home.includes('Záběr z reklamy vytvořené v Qads'))
  for (const n of ['01', '02', '03', '04']) {
    const all = home + read('../app/qads/QadsShowcase.tsx') + read('../app/qads/QadsCommunityWall.tsx') + read('../app/qads/QadsResults.tsx')
    assert.ok(all.includes(`<b>${n}</b>`), n)
  }
  // no price typed into the steps
  assert.ok(!/\d+\s*(kr|cr|Kč|credits?)\b/.test(home))
  for (const c of ['qh-cap', 'qh-step', 'qp-video', 'qx-n', 'qz-share-toggle']) assert.ok(css.includes('.ad.hr .qzh .' + c), c)
})

test('owner pins: a clean composer corner and a hero that is not generic on phones', () => {
  // „tenhle roh“: the photo well takes the pane's cut and its margin no longer collapses through the pane
  assert.match(css, /\.ad\.hr \.qzh \.qz-box\.glass \{ display: flow-root;/)
  assert.match(css, /\.ad\.hr \.qzh \.qz-drop \{[^}]*--qd-k:[^}]*clip-path: polygon\(/)
  assert.match(css, /\.ad\.hr \.qzh \.qz-drop::after \{[^}]*rotate\(45deg\)/)
})

test('owner 2026-12-16: a clean hero, not so much text, no panes on panes', () => {
  const client = read('../app/qads/QadsGeneratorClient.tsx')
  const home = read('../app/qads/QadsHome.tsx')
  const hero = client.slice(client.indexOf('<header className="qz-hero">'), client.indexOf('</header>'))
  // kicker, headline, one sentence — no slab, no model chips, no ticks in the hero
  for (const gone of ['qh-slab', 'QadsHeroChecks', 'qh-stack', 'qh-checks']) assert.ok(!hero.includes(gone) && !home.includes(`className="${gone}"`), gone)
  const sub = home.slice(home.indexOf('export function QadsHeroSub'), home.indexOf('const ICON'))
  assert.equal((sub.match(/<p /g) ?? []).length, 1)
  for (const m of sub.matchAll(/'([^']{12,})'/g)) assert.ok(m[1].length <= 64, m[1])
  // the models are named once, in the strip under the composer
  assert.ok(client.includes('<QadsModelStrip locale={locale} />'))
  // on phones the four steps are rows of one list, not four panes
  assert.match(css, /\.ad\.hr \.qzh \.qh-step\.glass::before, \.ad\.hr \.qzh \.qh-step\.glass::after \{ content: none; \}/)
})

test('the holiday offer shows once: the page’s own strip, the app banner steps aside on /qads', () => {
  const banner = read('../components/AnnouncementBanner.tsx')
  assert.match(banner, /const ownStrip = promo && pathname === '\/qads'/)
  assert.match(banner, /if \(ownStrip\) return null/)
  assert.match(banner, /setProperty\('--banner-h', ownStrip \? '0px'/)
  assert.match(css, /\.ad\.hr \.qzh \.nav \{ top: var\(--banner-h, 0px\); \}/)
})
