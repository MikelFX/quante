// The AssetraDigital website in four languages (owner 2026-12-16: „klasický výběr ruční jazyků… z
// angličtiny, češtiny, němčiny a ruštiny… na všech stránkách“). The words stay written in Czech; the
// other languages are dictionaries keyed by the Czech (content/assetra/i18n). These tests fail when a
// Czech text the website shows has no translation, when a component asks for a word nobody
// translated, and when the pages / routing stop following the visitor's choice.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'
import ts from 'typescript'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const I = await import('../lib/web-i18n.ts')
const C = await import('../content/assetra/i18n/content.ts')
const { ROWS_UI } = await import('../content/assetra/i18n/ui.ts')
const { ROWS_CLIENT } = await import('../content/assetra/i18n/client-rows.ts')
const D = await import('../lib/domains.ts')
const { LEAD_NEEDS } = await import('../lib/assetra/lead.ts')

const CONTENT_ROWS = Object.entries(C).filter(([k]) => k.startsWith('ROWS_')).flatMap(([, v]) => v)
const ALL = [...CONTENT_ROWS, ...ROWS_UI, ...ROWS_CLIENT]
const SERVER = I.dict(...Object.entries(C).filter(([k]) => k.startsWith('ROWS_')).map(([, v]) => v), ROWS_UI, ROWS_CLIENT)
const CLIENT = I.dict(ROWS_CLIENT)

test('every row has all four languages and keeps its {slots}', () => {
  const slots = (s) => (s.match(/\{\{?[\w_?]+\}?\}/g) || []).sort().join('|')
  for (const r of ALL) {
    assert.equal(r.length, 4, r[0])
    for (const x of r) assert.ok(typeof x === 'string' && x.trim(), `empty translation for „${r[0]}“`)
    for (const x of r.slice(1)) {
      // legal blanks {{_…}} are labels and are translated; facts {{key}} and slots {name} must stay
      const keep = (s) => slots(s).split('|').filter((k) => !k.startsWith('{{_')).join('|')
      assert.equal(keep(x), keep(r[0]), `slots differ: „${r[0]}“ → „${x}“`)
    }
  }
})

/** Names and addresses: the same in every language. */
const SAME = new Set(['El. Sklad', 'Michal Svoboda', 'Švermova 441/12, 273 43 Buštěhrad', 'Zásilkovna', 'Video 9:16', 'Branka', 'Quante', 'Qgent', 'Qads', 'Qails', 'Kapsa', 'Comgate', 'Fakturoid', 'Software', 'Build', 'Character', 'Hosting', 'Starter', 'Growth', 'Scale'])
/** A single capitalised word (a nav label, a card title) is words too, even without diacritics. */
const isWords = (s) => I.looksLikeText(s) || /^[A-ZÁ-Ž][a-zá-ž]{2,}$/.test(I.norm(s))

test('every Czech text in the website content has a translation', () => {
  const AREAS = ['ai', 'site', 'products', 'kapsa', 'el-sklad', 'el-sklad-studie', 'docthink', 'agents', 'data-labels', 'legal', 'pro']
  const missing = new Set()
  const walk = (v, key, depth = 0) => {
    if (depth > 12 || v == null) return
    if (typeof v === 'string') {
      if (key !== null && I.KEEP_KEYS.has(key)) return
      if (isWords(v) && !SERVER.de.has(I.norm(v)) && !SAME.has(I.norm(v))) missing.add(I.norm(v))
      return
    }
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key, depth + 1))
    if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1)
  }
  return Promise.all(AREAS.map((a) => import(`../content/assetra/${a}.ts`))).then((mods) => {
    for (const m of mods) for (const [k, v] of Object.entries(m)) if (typeof v !== 'function') walk(v, k)
    walk([...LEAD_NEEDS], null)
    assert.deepEqual([...missing], [], 'Czech texts without a row in content/assetra/i18n')
  })
})

/** Every Czech key a website component asks t() / tf() / tr() for (string literals, both arms of a ?:). */
function componentKeys() {
  const files = []
  const walkDir = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walkDir(p)
      else if (/\.tsx?$/.test(f)) files.push(p)
    }
  }
  walkDir(fileURLToPath(new URL('app/(site)/_components', ROOT)))
  walkDir(fileURLToPath(new URL('app/(site)/(web)', ROOT)))
  const out = []
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    if (/_components\/quante\/|module-visual/.test(f)) continue
    const client = /^['"]use client['"]/.test(src.trimStart())
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const lits = (n, acc) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) acc.push(n.text)
      else if (ts.isConditionalExpression(n)) { lits(n.whenTrue, acc); lits(n.whenFalse, acc) }
      else if (ts.isBinaryExpression(n) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind)) { lits(n.left, acc); lits(n.right, acc) }
      else if (ts.isParenthesizedExpression(n)) lits(n.expression, acc)
      return acc
    }
    const visit = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', 'tf', 'tr'].includes(n.expression.text) && n.arguments[0]) {
        for (const k of lits(n.arguments[0], [])) out.push({ k, client, f })
      }
      // L({ … }) with words written right in the component: every text property counts as a key
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'L' && n.arguments[0] && ts.isObjectLiteralExpression(n.arguments[0])) {
        for (const pr of n.arguments[0].properties) {
          if (!ts.isPropertyAssignment(pr)) continue
          const name = pr.name.getText(sf)
          if (I.KEEP_KEYS.has(name)) continue
          for (const k of lits(pr.initializer, [])) if (I.looksLikeText(k)) out.push({ k, client, f })
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return out
}

test('every word a website component asks for is translated, client words in the browser dictionary', () => {
  const keys = componentKeys()
  assert.ok(keys.length > 150, `the components translate their words (${keys.length})`)
  const lacks = keys.filter(({ k, client }) => !(client ? CLIENT : SERVER).ru.has(I.norm(k))).map(({ k, f }) => `${f.split('app/(site)/')[1]}: ${k}`)
  assert.deepEqual(lacks, [])
})

test('client components never import the whole dictionary, server sections never the client one', () => {
  const files = []
  const walkDir = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walkDir(p); else if (/\.tsx?$/.test(f)) files.push(p) } }
  walkDir(fileURLToPath(new URL('app/(site)', ROOT)))
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    const client = /^['"]use client['"]/.test(src.trimStart())
    if (client) assert.doesNotMatch(src, /from '@\/content\/assetra\/i18n'/, f)
  }
  assert.doesNotMatch(read('content/assetra/i18n/client.tsx'), /\.\/content'/)
})

test('no forbidden names slip into a translation', () => {
  for (const r of ALL) {
    for (const x of r.slice(1)) {
      assert.doesNotMatch(x, /s\.r\.o\.|GmbH|\bLtd\b|IMCO|ElevenLabs/i, x)
      if (!/IČO|DIČ/.test(r[0])) assert.doesNotMatch(x, /\bIČO\b|\bDIČ\b|company ID|VAT ID|USt-IdNr|(?<!\p{L})ИНН(?!\p{L})/iu, x)
    }
  }
})

test('lead form: the need is sent in Czech, only its label is translated', () => {
  assert.match(read('app/(site)/_components/home/sections.tsx'), /needs=\{SITE\.contactSection\.needs\.map\(\(v\) => \(\{ value: v, label: t\(v\) \}\)\)\}/)
  const form = read('app/(site)/_components/home/LeadForm.tsx')
  assert.match(form, /options=\{\[\.\.\.needs\]\}/)
  assert.doesNotMatch(form, /contactSection/)
  for (const n of LEAD_NEEDS) assert.notEqual(I.tr(CLIENT, 'de', n), n, n)
  assert.ok(I.KEEP_KEYS.has('need') && I.KEEP_KEYS.has('potreba'))
  // the ideas calculator writes its message in the page's language
  assert.match(read('app/(site)/_components/ai/IdeasCalc.tsx'), /ideaMessage\(\{[^}]*lang \}\)/)
})

test('tx translates text and leaves addresses, ids and values alone', () => {
  const d = I.dict([['Ahoj světe', 'Hello world', 'Hallo Welt', 'Привет, мир'], ['AI řešení', 'AI solutions', 'KI-Lösungen', 'AI-решения']])
  const v = I.tx(d, 'de', { title: 'Ahoj světe', href: 'Ahoj světe', need: 'AI řešení', items: ['AI řešení', 3], n: 2 })
  assert.deepEqual(v, { title: 'Hallo Welt', href: 'Ahoj světe', need: 'AI řešení', items: ['KI-Lösungen', 3], n: 2 })
  assert.equal(I.tx(d, 'cs', v), v)
  assert.equal(I.tr(d, 'en', ' Ahoj  světe '), ' Hello world ')
  assert.equal(I.trf(I.dict([['Nápad {n}', 'Idea {n}', 'Idee {n}', 'Идея {n}']]), 'ru', 'Nápad {n}', { n: '03' }), 'Идея 03')
})

test('every website page is pre-rendered in each language under one public address', () => {
  const base = 'app/(site)/(web)/l/[lang]'
  const layout = read(`${base}/layout.tsx`)
  assert.match(layout, /generateStaticParams[\s\S]{0,60}SITE_LANGS/)
  assert.match(layout, /dynamicParams = false/)
  assert.match(layout, /<WebLangProvider lang=\{lang\}>/)
  assert.match(layout, /setWebLang\(lang\)/)
  for (const p of D.WEB_LANG_PATHS) {
    if (D.HOME_LANG_PATHS.includes(p)) continue // the cream pages: __tests__/home-langs.test.mjs
    // '/x/:path*' = a [slug] page or named subpages (/el-sklad/pripadova-studie)
    const sub = { '/el-sklad/:path*': '/el-sklad/pripadova-studie' }[p]
    const dir = p === '/' ? '' : sub ?? p.replace('/:path*', '/[slug]')
    const file = `${base}${dir}/page.tsx`
    assert.ok(existsSync(new URL(file, ROOT)), file)
    const src = read(file)
    assert.match(src, /await pageLang\(params\)/, file)
    assert.match(src, /siteShare\(\{[^}]*lang/, `${file}: canonical + hreflang per language`)
    assert.equal(D.followsLang(p.replace('/:path*', '/qads'), 'site'), true, p)
  }
  // the old Czech-only page files are gone
  for (const p of ['page.tsx', 'web-eshop/page.tsx', 'kapsa/page.tsx']) assert.equal(existsSync(new URL(`app/(site)/(web)/${p}`, ROOT)), false, p)
  // share metadata: canonical with ?lang=, all four languages + x-default as hreflang
  const seo = read('app/(site)/_components/seo.ts')
  assert.match(seo, /export function siteShare\(\{ path, title, description, type, lang = 'cs'(, image = siteOgImage)? \}/)
  assert.match(seo, /alternates: \{ canonical: url, languages: langAlternates\(path\) \}/)
})

test('legal pages say outside Czech that the Czech text is binding', () => {
  const doc = read('app/(site)/(web)/LegalDoc.tsx')
  assert.match(doc, /lang !== 'cs' &&/)
  assert.match(doc, /t\('Toto je překlad\. Závazné je české znění'\)/)
  assert.match(doc, /href=\{`\/\$\{d0\.slug\}\?lang=cs`\}/)
})

test('the Qgent assistant answers in the language picked on the website', () => {
  const w = read('app/(site)/_components/qgent/QgentWidget.tsx')
  assert.match(w, /messages: history, lang \}/)
  assert.match(read('app/api/qgent/public/route.ts'), /asSiteLang\(body\?\.lang\)/)
  const Q = read('packages/qgent/public.ts')
  assert.match(Q, /export function wrapVisitorMessage\(text: string, page\?: string, lang\?: string\)/)
})

test('the root site wrapper no longer claims Czech; the language wrapper does per variant', () => {
  assert.doesNotMatch(read('app/(site)/layout.tsx'), /id="top" lang="cs"/)
  assert.match(read('app/(site)/(web)/l/[lang]/layout.tsx'), /<div lang=\{lang\}/)
})
