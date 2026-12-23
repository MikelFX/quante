// The cream paper look on every page that is not in app/(home) (owner 2026-12-22: „Musí se to udělat na
// všech stránkách… Úplně na všech i na těch co jsou od quantecode.com. I quante“). CLAUDE.md §13zzg.
// packages/ui/styles/paper.css = the four-language website, paper-app.css = the tools and the app.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const root = new URL('..', import.meta.url).pathname
const read = (p) => readFileSync(join(root, p), 'utf8')
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const walk = (d) => readdirSync(join(root, d)).flatMap((n) => { const p = join(d, n); return statSync(join(root, p)).isDirectory() ? walk(p) : [p] })
/** A selector list split at its top-level commas, never inside :is(…). */
const parts = (sel) => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = '' } else cur += ch } out.push(cur.trim()); return out.filter(Boolean) }
const selectors = (css) => strip(css).replace(/@[\w-]+[^{;]*\{(?=[^{}]*\{)/g, '').split('}').map((r) => r.split('{')[0].trim()).filter((s) => s && !s.startsWith('@') && !/^(from|to|[\d.]+%)/.test(s))

/** Stylesheets that paint with tokens only: the shared app pieces and every tool's own sheet. */
const APP_SHEETS = [
  'packages/ui/styles/paper-app.css', 'app/(app)/app.css', 'app/(app)/dashboard/grideet.css', 'app/(app)/admin/admin.css', 'app/(app)/marketplace/marketplace.css',
  'app/(app)/new/new.css', 'app/(app)/project/[id]/studio.css', 'app/start/start.css', 'app/qscan/qscan.css', 'app/qgent/qgent.css', 'app/qbox/qbox.css',
  'app/founders/founders.css', 'app/qads/qads.css', 'app/qads/qads-panels.css', 'app/plnolet/plnolet.css',
]

test('the website sheet: scoped to .ad.hr, keyframes prefixed, colours in the token block', () => {
  const css = read('packages/ui/styles/paper.css')
  for (const sel of selectors(css)) for (const one of parts(sel)) assert.match(one, /^(:where\()?(\[data-motion="off"\] )?\.ad\.hr\b/, one)
  for (const [, k] of strip(css).matchAll(/@keyframes\s+([\w-]+)/g)) assert.match(k, /^ad-pp-/)
  const body = strip(css)
  const rest = body.slice(body.indexOf('}', body.indexOf('.ad.hr {')) + 1)
  // outside it only the drawn devices and the pictures of sample shops carry colours of their own
  const literals = rest.split('}').filter((r) => /#[0-9a-f]{3,8}\b/i.test(r) && !/\.(stagew|dev|svx-ph)\b/.test(r.split('{').slice(0, -1).join('{')))
  assert.deepEqual(literals, [], 'colour literals outside the token block')
})

test('the tools and the app paint with tokens, and every token they read exists', () => {
  const all = [...walk('app'), ...walk('packages'), ...walk('components')].filter((f) => f.endsWith('.css')).map(read).join('\n')
  // set inline by a component, or by next/font (packages/ui/fonts.ts)
  const inline = [...walk('app'), ...walk('packages'), ...walk('components')].filter((f) => /\.tsx?$/.test(f)).map(read).join('\n')
  for (const f of [...APP_SHEETS, 'packages/ui/styles/paper.css']) {
    const body = strip(read(f))
    if (f !== 'packages/ui/styles/paper.css') assert.doesNotMatch(body.replace(/mask(-image)?:[^;]+;/g, ''), /#[0-9a-f]{3,8}\b/i, `${f}: a colour literal`)
    for (const [, name] of body.matchAll(/var\((--[\w-]+)\)/g)) {
      assert.ok(new RegExp(`${name}\\s*:`).test(all) || inline.includes(`'${name}'`), `${f}: ${name} is read but never defined`)
    }
  }
})

test('paper, not glass: no blur behind anything, no dark theme, no mercury', () => {
  for (const f of [...APP_SHEETS, 'packages/ui/styles/paper.css', 'packages/ui/styles/cream.css', 'packages/ui/styles/app-tokens.css', 'app/globals.css']) {
    const body = strip(read(f))
    for (const [, v] of body.matchAll(/backdrop-filter:\s*([^;}]+)/g)) assert.match(v.trim(), /^none( !important)?$/, f)
    assert.doesNotMatch(body, /data-theme/, `${f}: there is one theme`)
  }
  for (const gone of ['packages/ui/styles/hrana.css', 'packages/ui/styles/hrana-app.css', 'packages/ui/styles/liquid.css', 'app/qads/liquid', 'packages/ui/particles']) assert.ok(!existsSync(join(root, gone)), gone)
})

test('every public tool page has the shared bar and footer on the paper root', () => {
  for (const f of ['app/qscan/QscanClient.tsx', 'app/qgent/QgentSwarmClient.tsx', 'app/qbox/QboxClient.tsx', 'app/agent-shops/page.tsx', 'app/founders/FoundersClient.tsx', 'app/qads/QadsGeneratorClient.tsx', 'app/(marketing)/layout.tsx']) {
    const t = read(f)
    assert.match(t, /className="ad hr"/, f)
    assert.match(t, /<CreamNav lang=/, `${f}: the bar`)
    assert.match(t, /<CreamFooter lang=\{\w+\} brief/, `${f}: the footer`)
  }
  // the website in four languages: the root in one layout, the bar and footer in the language's own
  assert.match(read('app/(site)/layout.tsx'), /className="ad hr"/)
  const web = read('app/(site)/(web)/l/[lang]/layout.tsx')
  assert.match(web, /<CreamNav lang=\{lang\} \/>[\s\S]*<CreamFooter lang=\{lang\} \/>/)
  // the wizard has one way out, not a menu
  const start = read('app/start/StartClient.tsx')
  assert.match(start, /className="ad hr"/)
  assert.match(start, /<Brand\b/)
  assert.doesNotMatch(start, /<CreamNav|<CreamFooter/)
  assert.match(read('components/auth/AuthPage.tsx'), /<div className="ad hr"><div className="hq au"/)
  const shell = read('app/(app)/AppShell.tsx')
  assert.ok(shell.indexOf('paper.css') < shell.indexOf('paper-app.css') && shell.indexOf('paper-app.css') < shell.indexOf('./app.css'), 'the app loads the paper before its own sheet')
})

// Owner 2026-12-20/22: one brand. „Quante“ and the Q names are gone from everything a person reads. What may
// still say them: where the old name is explained (Terms), addresses, stored values, technical headers and
// our own user agents.
test('no old names in what people read', () => {
  const OLD = /\bQ(uante|uanteCode|ads|scan|gent|dit|box|ails|-LIVE)\b/
  const ALLOWED = [
    ['app/(marketing)/terms/page.tsx', /were called Quante|nástroje jmenovaly Quante/],
    ['lib/fulfillment/', /^Quante \(info@/],
    ['lib/brand-names.ts', /^(QuanteCode|Quante|Qads|Qscan|Qgent|Qdit|Qbox|Q-LIVE)$/], // the map of former names → today's
    ['lib/qbox/services/gateway.ts', /^X-Qbox-Charged$/],
    ['lib/editor/bridge.ts', /What the merchant sees/], // a comment inside the script string
    ['lib/hosting/vercel.ts', /is shared by Quante projects/], // a log line for the operator
    ['lib/store-template/build.ts', /QUANTE_PROJECT_ID is injected|auto-fix/], // comments inside the store's files; the export scrubs them
  ]
  const found = []
  for (const f of ['app', 'components', 'content', 'lib'].flatMap(walk).filter((x) => /\.tsx?$/.test(x))) {
    const src = read(f)
    if (!OLD.test(src)) continue
    const sf = ts.createSourceFile(f, src, 99, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const visit = (n) => {
      let text = null
      if (ts.isJsxText(n)) text = n.text
      else if ((ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) && !ts.isImportDeclaration(n.parent) && !ts.isExportDeclaration(n.parent)) text = n.text
      if (text && OLD.test(text) && !ALLOWED.some(([p, rx]) => f.startsWith(p) && rx.test(text.trim()))) found.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${text.trim().replace(/\s+/g, ' ').slice(0, 120)}`)
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  assert.deepEqual(found, [])
})
