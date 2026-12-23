// The homepage and the tool pages in four languages (owner 2026-12-23 on a card: „Česky, ostatní
// přepínačem“): Czech by default, EN / DE / RU through ?lang=. Every English text of these pages, in the
// components and in content/home.ts + content/tools.ts, has a Czech, German and Russian row, and a
// row keeps the numbers of its English.
import test from 'node:test'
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
      return nextResolve(new URL(/\.\w+$/.test(base) ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) return nextResolve(specifier + '.ts', context)
    return nextResolve(specifier, context)
  },
})

const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const I = await import('../lib/home-i18n.ts')
const D = await import('../lib/domains.ts')
const { ROWS_CLIENT } = await import('../content/home-i18n/client-rows.ts')
const { ROWS_HOME } = await import('../content/home-i18n/home.ts')
const { ROWS_TOOLS } = await import('../content/home-i18n/tools.ts')
const { ROWS_PRICING } = await import('../content/home-i18n/pricing.ts')
const H = await import('../content/home.ts')
const T = await import('../content/tools.ts')

const ALL = [...ROWS_CLIENT, ...ROWS_HOME, ...ROWS_TOOLS, ...ROWS_PRICING]
const keys = (rows) => new Set(rows.map((r) => I.shape(r[0])))

// Every string handed to t() / tr() in the cream pages, /pricing included.
function calls() {
  const files = []
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f)) files.push(p)
    }
  }
  walk(fileURLToPath(new URL('app/(home)', ROOT)))
  files.push(fileURLToPath(new URL('components/cream/Talk.tsx', ROOT)))
  const out = { server: new Set(), client: new Set() }
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    const client = src.startsWith("'use client'")
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const lits = (n, acc) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) acc.push(n.text)
      else if (ts.isTemplateExpression(n)) {
        let s = n.head.text
        for (const sp of n.templateSpans) s += '{n}' + sp.literal.text
        acc.push(s)
      } else if (ts.isBinaryExpression(n) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(n.operatorToken.kind)) return acc
      else ts.forEachChild(n, (c) => { lits(c, acc) })
      return acc
    }
    const visit = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', 'tr'].includes(n.expression.text) && n.arguments.length === 1) {
        for (const s of lits(n.arguments[0], [])) if (/[A-Za-z]{2}/.test(s)) out[client ? 'client' : 'server'].add(I.norm(s))
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return out
}

// Templates whose cases have their own rows (HEAD, PACE, the seats) and the „Ads“ tool name.
const DYNAMIC = new Set(['{n} on a phone', '{n} {n} left', 'Ads'])

test('every text of the cream pages has a row in Czech, German and Russian', () => {
  const { server, client } = calls()
  const all = keys(ALL)
  const miss = [...server, ...client].filter((s) => !DYNAMIC.has(I.shape(s)) && !all.has(I.shape(s)))
  assert.deepEqual(miss, [], 'texts without a row')
  // client components carry only the small dictionary
  const small = keys(ROWS_CLIENT)
  assert.deepEqual([...client].filter((s) => !DYNAMIC.has(I.shape(s)) && !small.has(I.shape(s))), [], 'client texts outside ROWS_CLIENT')
  assert.doesNotMatch(read('content/home-i18n/client.tsx'), /home\.ts|tools\.ts/, 'the big rows never go to the browser')
})

test('every content text is translated, except addresses, ids and channel codes', () => {
  const KEEP = new Set(['id', 'href', 'page', 'url', 'need', 'img', 'src', 'clip', 'd', 'og', 'ink', 'bar', 'state', 'talk', 'terms'])
  const out = new Set()
  const walk = (v, k) => {
    if (typeof v === 'string') { if (!KEEP.has(k) && /[A-Za-z]{2}/.test(v)) out.add(I.norm(v)) }
    else if (Array.isArray(v)) v.forEach((x) => walk(x, k))
    else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, kk)
  }
  for (const k of ['TOOLS', 'SAMPLES', 'REPORT', 'FAQ', 'PLANS', 'MONTHLY', 'NEXT', 'AGENCY', 'SUBSCRIPTIONS', 'PRO_NOTE']) walk(H[k], null)
  for (const k of ['BRIEFS', 'IN_THE_STORE', 'COMPARE', 'PAGE_META', 'QUESTIONS', 'AGENCY_FEATURES', 'LOOKS', 'PLAN_STEPS', 'MONTH', 'FINDINGS', 'VERSIONS', 'PRICE_LIST']) walk(T[k], null)
  const all = keys(ALL)
  const miss = [...out].filter((s) => !/^(ig|tt|fb)$/.test(s) && !/^\d+ credits?$/.test(s) && !all.has(I.shape(s)))
  // store and product names stay as they are (Mamut, Axiom, Kōen …) — a name is a row only if it is a word
  const names = new Set(H.SAMPLES.map((x) => x.name))
  assert.deepEqual(miss.filter((s) => !names.has(s) && (s.includes(' ') || /^[a-z]/.test(s))), [], 'content texts without a row')
})

test('a row has four languages and keeps the numbers of its English', () => {
  for (const r of ALL) {
    assert.equal(r.length, 4, r[0])
    for (const x of r) assert.ok(typeof x === 'string' && x.trim(), r[0])
    const n = (s) => (I.shape(s).match(/\{n\}/g) ?? []).length
    for (const x of r.slice(1)) assert.equal(n(x), n(r[0]), `${r[0]} → ${x}`)
    const named = (s) => (s.match(/\{[a-z]+\}/g) ?? []).filter((m) => m !== '{n}').sort().join()
    for (const x of r.slice(1)) assert.equal(named(x), named(r[0]), `${r[0]} → ${x}`)
  }
  const d = I.homeDict(ALL)
  assert.equal(I.homeTr(d, 'cs', '{n} credits for a whole store.'.replace('{n}', '10') + ' You get 12 free when you sign up.'), '10 kreditů za celý obchod. Při registraci dostanete 12 zdarma.')
  assert.equal(I.homeTr(d, 'en', 'Build a store'), 'Build a store')
  assert.equal(I.homeTr(d, 'de', 'A text nobody wrote'), 'A text nobody wrote')
  assert.deepEqual([1, 3, 5].map((n) => I.creditWord(n, 'cs')), ['kredit', 'kredity', 'kreditů'])
  assert.deepEqual([1, 3, 5].map((n) => I.creditWord(n, 'ru')), ['кредит', 'кредита', 'кредитов'])
})

test('the cream pages are pre-rendered per language at one public address, Czech by default', () => {
  const base = 'app/(home)/l/[lang]'
  const layout = read(`${base}/layout.tsx`)
  assert.match(layout, /generateStaticParams[\s\S]{0,60}SITE_LANGS/)
  assert.match(layout, /dynamicParams = false/)
  assert.match(layout, /setHomeLang\(lang\)/)
  assert.match(layout, /<HomeLangProvider lang=\{lang\}>/)
  for (const p of D.HOME_LANG_PATHS) {
    assert.ok(D.WEB_LANG_PATHS.includes(p), p)
    assert.equal(D.followsLang(p, 'site'), true, p)
    const file = `${base}${p === '/' ? '' : p}/page.tsx`
    assert.ok(existsSync(new URL(file, ROOT)), file)
    const src = read(file)
    assert.match(src, /await homePageLang\(params\)/, file)
    assert.match(src, /generateMetadata = homeMetadata\(/, file)
    assert.ok(!existsSync(new URL(`app/(home)${p === '/' ? '' : p}/page.tsx`, ROOT)), `old ${p} is gone`)
  }
  assert.deepEqual([...D.ENGLISH_SITE_PATHS], [], 'every cream page follows the picked language, /pricing included')
  const meta = read('app/(home)/metadata.ts')
  assert.match(meta, /langUrl\(path, lang\)/)
  assert.match(meta, /langAlternates\(path\)/)
  assert.doesNotMatch(read('app/(home)/layout.tsx'), /lang="en"/)
})
