// The Quante app, the wizard and the tool pages in „Hrana“ glass (owner 2026-12-14: „Stránka /start má
// ještě starý design… i dashboard… i qbox a eshopy pro agenty“). CLAUDE.md §13zu.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const read = (p) => readFileSync(join(root, p), 'utf8')
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const parts = (sel) => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = '' } else cur += ch } out.push(cur.trim()); return out.filter(Boolean) }
const selectors = (css) => strip(css).replace(/@media[^{]+\{/g, '').split('}').map((r) => r.split('{')[0].trim()).filter((s) => s && !/^(from|to|\d+%)/.test(s))
const defs = () => ['packages/ui/styles/hrana-app.css', 'packages/ui/styles/hrana.css', 'packages/ui/styles/app-tokens.css', 'packages/ui/styles/assetra.css', 'app/globals.css'].map(read).join('\n')
const at = (text, s) => { const i = text.indexOf(s); assert.ok(i >= 0, s); return i }

test('the app shell is Hrana glass (not the Studio): studio of light, Quante green, --q-* in Hrana values', () => {
  const shell = read('app/(app)/AppShell.tsx')
  assert.match(shell, /<div className=\{isStudio \? 'ad ad-app' : 'ad ad-app hr'\}/)
  assert.match(shell, /<div className=\{isStudio \? undefined : 'ad-q hq'\} style=\{\{ display: 'contents' \}\}>/)
  assert.ok(at(shell, "import '@ad/ui/styles/assetra.css'") < at(shell, "import '@ad/ui/styles/hrana.css'"))
  assert.ok(at(shell, "import '@ad/ui/styles/hrana.css'") < at(shell, "import '@ad/ui/styles/hrana-app.css'"))
  assert.ok(at(shell, "import '@ad/ui/styles/hrana-app.css'") < at(shell, "import './app.css'"))
  for (const gone of ['LiquidStudio', 'liquid.css', 'liquidFontVars', 'ad-app-ambient']) assert.ok(!shell.includes(gone), gone)
  // the current page is a neutral plate, never green
  assert.match(shell, /className="ad-app-link" aria-current=\{active \? 'page' : undefined\}/)
  assert.match(shell, /className="ad-app-tab" aria-current=\{active \? 'page' : undefined\}/)
  const app = read('app/(app)/app.css')
  assert.match(app, /\.ad\.ad-app\.ad-app:not\(\.hr\) \{/, 'the old --bg mapping stays only in the Studio')
  assert.match(app, /\.ad\.ad-app:not\(\.hr\)::after \{/, 'no pixel grain under the glass')
})

test('page titles are plain text, cards are panes of glass', () => {
  for (const p of ['dashboard/page.tsx', 'billing/page.tsx', 'settings/page.tsx', 'marketplace/page.tsx', 'new/batch/page.tsx']) {
    const t = read(`app/(app)/${p}`)
    assert.doesNotMatch(t, /LiquidHeading/, p)
    assert.match(t, /<h1 className="q-h1">/, p)
  }
  for (const f of ['app/(app)/dashboard/GrideetClient.tsx', 'app/(app)/dashboard/GrideetEmpty.tsx', 'app/(app)/new/batch/page.tsx']) {
    for (const m of read(f).matchAll(/className=[{"`]([^"`}]*q-card[^"`}]*)/g)) assert.match(m[1], /\bglass\b/, `${f}: ${m[1]}`)
  }
})

test('/start is Hrana glass: no mercury, no cubes', () => {
  const c = read('app/start/StartClient.tsx')
  assert.match(c, /<div className="ad hr qz-root" lang=\{locale\}>\n\s*<div className="ad-q hq qnt-public qp-dark qz qo">/)
  for (const gone of ['QadsBackdrop', 'QadsGlassLight', 'LiquidStage', 'qads-liquid.css', 'data-liquid', 'liquidFontVars']) assert.ok(!c.includes(gone), gone)
  assert.match(c, /<HranaLight \/>/)
  assert.match(c, /<h1 className="qo-h1" tabIndex=\{-1\} ref=\{headRef\}>/)
  assert.match(c, /className="qo-card glass"/)
  assert.match(c, /className="qz-box glass qo-box"/)
  assert.ok(at(c, "import '@ad/ui/styles/hrana.css'") < at(c, "import '@ad/ui/styles/hrana-app.css'"))
  assert.ok(at(c, "import '@ad/ui/styles/hrana-app.css'") < at(c, "import './start.css'"))
})

test('hrana-app.css: scoped to .hq, literals only in its two token blocks, every token it reads exists', () => {
  const css = read('packages/ui/styles/hrana-app.css')
  for (const sel of selectors(css)) for (const one of parts(sel)) assert.match(one, /^(\[data-theme="light"\] )?\.ad\.hr \.hq([.\s:[]|$)/, one)
  const body = strip(css)
  const end = body.indexOf('}', body.indexOf('[data-theme="light"] .ad.hr .hq {'))
  const rest = body.slice(end)
  assert.doesNotMatch(rest.replace(/#(fff|000)\b/g, ''), /#[0-9a-f]{3,8}\b/i)
  for (const m of rest.matchAll(/rgb\((\d+) (\d+) (\d+)/g)) assert.ok(['0 0 0', '255 255 255'].includes(`${m[1]} ${m[2]} ${m[3]}`), m[0])
  const all = defs()
  for (const [, name] of body.matchAll(/var\((--[\w-]+)/g)) assert.ok(new RegExp(`${name}\\s*:`).test(all), `${name} is read but never defined`)
  // /qads shares the tokens instead of a copy of its own
  assert.doesNotMatch(read('app/qads/qads-hrana.css'), /--q-s1:/)
})

test('the Hrana blocks of app.css and start.css read tokens only', () => {
  for (const f of ['app/(app)/app.css', 'app/start/start.css', 'app/qscan/qscan.css', 'app/qgent/qgent.css', 'app/qbox/qbox.css']) {
    const from = '/* ── „Hrana“ glass'
    const text = read(f)
    const block = strip(text.slice(at(text, from)))
    assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i, f)
    assert.doesNotMatch(block, /rgba?\(\d/, f)
    const all = defs() + text
    for (const [, name] of block.matchAll(/var\((--[\w-]+)/g)) assert.ok(new RegExp(`${name}\\s*:`).test(all), `${f}: ${name}`)
    for (const sel of selectors(block)) for (const one of parts(sel)) assert.match(one, /^(\[data-theme="light"\] )?\.ad\.hr[ .]/, `${f}: ${one}`)
  }
})

test('nothing in the app, the wizard or the tool pages still pours mercury', () => {
  const walk = (d) => readdirSync(join(root, d)).flatMap((n) => { const p = join(d, n); return statSync(join(root, p)).isDirectory() ? walk(p) : [p] })
  for (const f of ['app/(app)', 'app/start', 'app/qscan', 'app/qgent', 'app/qbox', 'app/agent-shops', 'app/(marketing)', 'app/login', 'app/signup'].flatMap(walk).filter((f) => /\.tsx?$/.test(f) && !f.includes('/project/'))) {
    assert.doesNotMatch(read(f), /@ad\/ui\/liquid|LiquidStage|QadsBackdrop|data-liquid|ParticleMode mode="site"|qads-liquid\.css|qp-bg-grid/, f)
  }
})

test('part 2 (owner: „Projdi úplně všechny stránky“): /qscan, /qgent, /qbox, /agent-shops, sign-in, legal pages', () => {
  for (const [f, cls] of [
    ['app/qscan/QscanClient.tsx', 'qs'], ['app/qgent/QgentSwarmClient.tsx', 'qs qg'],
    ['app/qbox/QboxClient.tsx', 'qb'], ['app/agent-shops/page.tsx', 'qb'],
  ]) {
    const c = read(f)
    assert.match(c, new RegExp('<div className="ad hr qz-root">\\n\\s*<div className="ad-q hq qnt-public qp-dark qz ' + cls + '"'), f)
    assert.match(c, /<HranaLight \/>/, f)
    assert.match(c, /<QuanteTopNav locale=\{(?:locale|navLang)\} \/>/, f)
    assert.ok(at(c, "import '@ad/ui/styles/hrana.css'") < at(c, "import '@ad/ui/styles/hrana-app.css'"), f)
    assert.doesNotMatch(c, /PublicNav/, f)
  }
  for (const f of ['app/qscan/QscanClient.tsx', 'app/qgent/QgentSwarmClient.tsx']) assert.match(read(f), /<h1 className="qz-h1">/, f)
  assert.match(read('app/qscan/QscanClient.tsx'), /className="qz-box glass qs-box"/)
  for (const f of ['app/qbox/QboxClient.tsx', 'app/qbox/QboxDocs.tsx', 'app/agent-shops/page.tsx']) assert.doesNotMatch(read(f), /className="qb-card(?! glass)/, f)
  const auth = read('app/qbox/authorize/page.tsx')
  assert.match(auth, /<div className="ad-q hq qnt-public qp-dark qz qb"/)
  assert.match(auth, /className="qb-card glass"/)
  assert.match(auth, /className="qz-b">Cancel/)
  for (const f of ['app/login/page.tsx', 'app/signup/page.tsx']) {
    const c = read(f)
    assert.match(c, /<div className="ad hr qz-root">\n\s*<div className="ad-q hq qnt-public qp-dark"/, f)
    assert.match(c, /<HranaLight \/>/, f)
  }
  assert.match(read('app/(marketing)/layout.tsx'), /<div className="ad-q hq qnt-public qp-dark qlg"/)
  // sign-in has square corners like everything else in Hrana
  assert.doesNotMatch(read('components/auth/QuanteClerk.tsx'), /borderRadius: '(?!0px)/)
})
