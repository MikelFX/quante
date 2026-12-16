// El. Sklad case study (owner 2026-12-16): /el-sklad/pripadova-studie + a strip in the homepage showcase
// and on /el-sklad. The customer is never named anywhere (owner 2026-12-03), every figure comes from the
// app's release history or from the owner, and a section without confirmed content is not rendered.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'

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
const { elSkladStudy: s } = await import('../content/assetra/el-sklad-studie.ts')
const { studySections, caseStudies } = await import('../content/assetra/case-studies.ts')
const { productBySlug } = await import('../content/assetra/products.ts')
const { ROWS_EL_SKLAD } = await import('../content/assetra/i18n/content.ts')
const { SITE_PATHS } = await import('../lib/domains.ts')
const { agentPageId } = await import('../lib/agents/page-ids.ts')
const { agentPage, agentPages } = await import('../lib/agents/pages.ts')

const FILES = [
  'content/assetra/el-sklad-studie.ts',
  'content/assetra/case-studies.ts',
  'app/(site)/_components/case-study/CaseStudyPage.tsx',
  'app/(site)/_components/case-study/parts.tsx',
  'app/(site)/(web)/l/[lang]/el-sklad/pripadova-studie/page.tsx',
]

test('the customer is never named: not in the copy, the code, the agent page or a picture name', () => {
  const md = agentPage('el-sklad-studie').markdown
  const pics = readdirSync(new URL('public/el-sklad/', ROOT)).join(' ')
  for (const text of [...FILES.map(read), md, JSON.stringify(s), pics]) {
    assert.doesNotMatch(text, /imco|entremont|s\.\s?r\.\s?o\.|IČO\s*\d/i)
  }
})

test('figures are facts with a source, never placeholders', () => {
  assert.ok(s.metrics.length >= 2)
  for (const m of s.metrics) {
    assert.ok(['release', 'owner'].includes(m.source), m.label)
    assert.ok(m.value && !/\[|\]|TODO|\?/.test(m.value + m.label), m.label)
  }
  const all = JSON.stringify(s)
  assert.doesNotMatch(all, /\[(doba|telefon|číslo|cislo)\]|TODO|lorem/i)
  // the timeline shows dates and versions, never commit hashes (they would lead to the customer's repository)
  for (const t of s.timeline.steps) assert.match(t.hash, /^(\d{1,2}\. \d{1,2}\.|v0\.\d+(–0\.\d+)?)$/, t.title)
})

test('sections without confirmed content are not rendered', () => {
  const base = { ...s, problem: { ...s.problem, text: null }, results: { ...s.results, items: [] }, quote: null }
  assert.deepEqual(studySections(base), ['reseni', 'vyvoj', 'pro-vas'])
  assert.deepEqual(studySections({ ...base, problem: { ...s.problem, text: 'x' } }), ['vychozi-stav', 'reseni', 'vyvoj', 'pro-vas'])
  assert.deepEqual(studySections({ ...base, quote: { text: 'x', who: 'y' } }), ['reseni', 'vyvoj', 'vysledky', 'pro-vas'])
  const src = read('app/(site)/_components/case-study/CaseStudyPage.tsx')
  assert.match(src, /studySections\(study\)/)
  assert.match(src, /\{s\.quote && \(/)
  if (!s.quote) assert.doesNotMatch(agentPage('el-sklad-studie').markdown, /^> .*\n>\n> /m)
})

test('one template for every product: data shape, generic page, generic teaser', async () => {
  const all = await caseStudies()
  assert.ok(all.includes(s))
  for (const st of all) {
    assert.ok(productBySlug(st.product), st.product)
    assert.equal(st.shots.length, 3)
    for (const k of ['label', 'title', 'text', 'message', 'more']) assert.ok(st.cta[k], k)
    assert.ok(st.cta.bullets.length >= 2)
  }
  const page = read('app/(site)/_components/case-study/CaseStudyPage.tsx')
  // the page knows no product: everything comes from the study + its product
  assert.doesNotMatch(page, /el-sklad|El\. Sklad|elSklad/)
  assert.match(read('app/(site)/(web)/l/[lang]/el-sklad/pripadova-studie/page.tsx'), /<CaseStudyPage study=\{elSkladStudy\} \/>/)
})

test('„Chci podobný sklad“ fills the contact form with the product need and the study message', () => {
  assert.equal(s.cta.label, 'Chci podobný sklad')
  const page = read('app/(site)/_components/case-study/CaseStudyPage.tsx')
  assert.match(page, /const need = product\.need/)
  assert.equal((page.match(/<SimilarCta need=\{need\} message=\{s\.cta\.message\} label=\{s\.cta\.label\}/g) || []).length, 2)
  assert.match(page, /id="pro-vas"/)
  assert.match(page, /<Contact num=/)
  assert.ok(productBySlug('el-sklad').need)
  // every Czech text of the CTA has its translations
  const cs = new Set(ROWS_EL_SKLAD.map((r) => r[0]))
  for (const t of [s.cta.label, s.cta.title, s.cta.text, s.cta.message, s.cta.more, ...s.cta.bullets, 'Pro vás', 'Hodí se hlavně pro']) assert.ok(cs.has(t), t)
})

test('one page, one path: website host, sitemap, agents, links from the homepage and /el-sklad', () => {
  assert.equal(s.path, '/el-sklad/pripadova-studie')
  assert.ok(SITE_PATHS.includes('/el-sklad/:path*'))
  assert.match(read('app/sitemap.ts'), /'\/el-sklad\/pripadova-studie'/)
  assert.equal(agentPageId('/el-sklad/pripadova-studie', 'site'), 'el-sklad-studie')
  assert.equal(agentPageId('/el-sklad/pripadova-studie.md', 'site'), 'el-sklad-studie')
  assert.ok(agentPages().some((p) => p.id === 'el-sklad-studie'))
  assert.match(agentPage('el-sklad').markdown, /pripadova-studie\.md/)
  assert.match(read('app/(site)/_components/ai/sections.tsx'), /<StudyTeaser study=\{elSkladStudy\} \/>/)
  assert.match(read('app/(site)/_components/el-sklad/sections.tsx'), /<StudyTeaser study=\{elSkladStudy\} \/>/)
  assert.match(agentPage('el-sklad-studie').markdown, /Chci podobný sklad/)
})

test('styles: scoped to the Hrana root, tokens only, glass overrides strong enough to win', () => {
  const css = read('packages/ui/styles/hrana.css')
  const block = css.slice(css.indexOf('/* El. Sklad case study'))
  for (const rule of block.split('}').map((r) => r.trim()).filter((r) => r && !r.startsWith('@media') && !r.startsWith('/*'))) {
    const sel = rule.replace(/^@media[^{]*\{/, '').split('{')[0].trim()
    if (sel) for (const one of sel.split(',')) assert.match(one.trim(), /^\.ad\.hr /, one)
  }
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgba?\(/i)
  for (const m of block.matchAll(/^(.*)\{[^}]*--fn:/gm)) assert.match(m[1], /\.glass|li\.glass/, m[1])
  // the strip on the homepage is not a second green action: a plain glass button
  assert.doesNotMatch(read('app/(site)/_components/case-study/parts.tsx'), /variant="pri"|SimilarCta/)
})
