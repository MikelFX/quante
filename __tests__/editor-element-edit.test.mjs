// "Ask Quante" v2 (lib/editor/element-edit.ts, 2026-12-08): the model sees the whole store
// and what the merchant sees, answers find → replace edits, repairs failures.
// Usage: node --test __tests__/editor-element-edit.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const E = await import(new URL('../lib/editor/element-edit.ts', import.meta.url).href)
const O = await import(new URL('../lib/editor/oid.ts', import.meta.url).href)
const B = await import(new URL('../lib/editor/bridge.ts', import.meta.url).href)
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const PAGE = `import { Hero } from '@/components/store/Hero'
import ProductCard from '../components/store/ProductCard'
import { products } from '@/data/products'

export default function HomePage() {
  return (
    <main className="px-4">
      <section className="py-20">
        <Hero title="Svíčky pro večery" />
      </section>
      <section className="grid grid-cols-3 gap-6">
        {products.map((p) => <ProductCard key={p.id} product={p} />)}
      </section>
    </main>
  )
}
`
const HERO = `export function Hero({ title }: { title: string }) {
  return (
    <div className="relative rounded-store border border-border p-4">
      <img src="/hero.jpg" alt="" className="w-3/4 h-auto object-contain" />
      <h1 className="font-heading text-5xl animate-fade-in">{title}</h1>
    </div>
  )
}
`
const CARD = `import Link from 'next/link'
export default function ProductCard({ product }: { product: { name: string; slug: string } }) {
  return (
    <Link href={'/products/' + product.slug} className="block">
      <span className="text-muted">{product.name}</span>
    </Link>
  )
}
`
const CSS = `@keyframes fade-in { from { opacity: 0 } to { opacity: 1 } }\n.animate-fade-in { animation: fade-in .4s ease both }\n`
const TEXT = {
  'app/page.tsx': PAGE,
  'components/store/Hero.tsx': HERO,
  'components/store/ProductCard.tsx': CARD,
  'styles/store.css': CSS,
  'data/products.ts': `export const products = [{ id: '1', name: 'Levandule', slug: 'levandule' }]\n`,
  'data/config.ts': `export const config = { brand: { name: 'Lípa' } }\n`,
  'lib/i18n.ts': `export const t = (k: string) => k\n`,
}
const inst = O.instrumentFiles(TEXT)
const oidOf = (file, tag) => Object.values(inst.nodes).find((n) => n.file === file && n.tag === tag)?.oid

test('the element index matches the instrumentation (same pre-order walk)', () => {
  for (const n of Object.values(inst.nodes)) {
    const loc = E.locateElement(inst.nodes, TEXT, n.oid)
    assert.ok(loc, n.oid)
    assert.equal(loc.tag, n.tag)
    assert.ok(loc.opening.startsWith(`<${n.tag}`), loc.opening)
  }
  const img = E.locateElement(inst.nodes, TEXT, oidOf('components/store/Hero.tsx', 'img'))
  assert.equal(img.file, 'components/store/Hero.tsx')
  assert.equal(img.line, 4)
  assert.equal(img.component, 'Hero')
  const around = E.enclosingInFile('components/store/Hero.tsx', HERO, inst.nodes[oidOf('components/store/Hero.tsx', 'img')].index)
  assert.equal(around.length, 1)
  assert.match(around[0].opening, /^<div className="relative rounded-store/)
})

test('importers are found by alias and by relative path', () => {
  assert.deepEqual(E.importersOf('components/store/Hero.tsx', TEXT), ['app/page.tsx'])
  assert.deepEqual(E.importersOf('components/store/ProductCard.tsx', TEXT), ['app/page.tsx'])
  assert.deepEqual(E.importersOf('app/page.tsx', TEXT), [])
})

test('click context from the browser is bounded and cleaned', () => {
  assert.equal(E.sanitizeClickContext(null), null)
  const ctx = E.sanitizeClickContext({
    route: '/products/x',
    viewport: 99999,
    instance: 2, count: 6,
    ancestors: ['1.2', 'bad oid', '1.2', '3.0', ...Array.from({ length: 30 }, (_, i) => `4.${i}`)],
    tree: [
      { oid: '1.0', tag: 'DIV', depth: 0, cls: 'relative p-4', text: 'Hi <script>', box: [0, 0, 400.4, 300], style: { padding: '16px', evil: 'x', objectFit: '<b>' } },
      { oid: null, tag: 'img', depth: 1, cls: '', text: '', box: [16, 16, 300, 200], style: { objectFit: 'contain' }, natural: [1200, 800] },
      { tag: 'img', box: [1, 2] },
      { tag: 'x y', box: [0, 0, 1, 1] },
    ],
  })
  assert.equal(ctx.route, '/products/x')
  assert.equal(ctx.viewport, 5000)
  assert.equal(ctx.instance, 2)
  assert.equal(ctx.count, 6)
  assert.equal(ctx.ancestors[0], '1.2')
  assert.equal(ctx.ancestors[1], '3.0')
  assert.ok(ctx.ancestors.length <= 14)
  assert.equal(ctx.tree.length, 2)
  assert.equal(ctx.tree[0].tag, 'div')
  assert.equal(ctx.tree[0].text, 'Hi script')
  assert.deepEqual(ctx.tree[0].box, [0, 0, 400, 300])
  assert.deepEqual(Object.keys(ctx.tree[0].style).sort(), ['objectFit', 'padding'])
  assert.equal(ctx.tree[0].style.objectFit, 'b')
  assert.deepEqual(ctx.tree[1].natural, [1200, 800])
})

test('the whole store goes to the model, render-path files first, locked files never', () => {
  const visible = (p) => p !== 'lib/i18n.ts'
  const { shown, omitted } = E.orderStoreFiles({ text: TEXT, visible, priority: ['components/store/Hero.tsx', 'app/page.tsx'] })
  const paths = shown.map((f) => f.path)
  assert.deepEqual(paths.slice(0, 2), ['components/store/Hero.tsx', 'app/page.tsx'])
  assert.ok(paths.includes('styles/store.css') && paths.includes('data/products.ts') && paths.includes('components/store/ProductCard.tsx'))
  assert.ok(!paths.includes('lib/i18n.ts'))
  assert.deepEqual(omitted, [])
  // Over the budget: priority files stay, the rest is listed by name.
  const tight = E.orderStoreFiles({ text: TEXT, visible, priority: ['components/store/Hero.tsx'], budget: 400 })
  assert.equal(tight.shown[0].path, 'components/store/Hero.tsx')
  assert.ok(tight.omitted.length > 0)
})

test('the prompt says what the merchant sees and where it is written', () => {
  const frame = oidOf('components/store/Hero.tsx', 'div')
  const img = oidOf('components/store/Hero.tsx', 'img')
  const section = Object.values(inst.nodes).find((n) => n.file === 'app/page.tsx' && n.tag === 'section').oid
  const click = E.sanitizeClickContext({
    route: '/', viewport: 1280, instance: 0, count: 1,
    ancestors: [section, oidOf('app/page.tsx', 'main')],
    tree: [
      { oid: frame, tag: 'div', depth: 0, cls: 'relative rounded-store border border-border p-4', text: '', box: [0, 0, 600, 420], style: { padding: '16px', borderRadius: '12px' } },
      { oid: img, tag: 'img', depth: 1, cls: 'w-3/4 h-auto object-contain', text: '', box: [16, 16, 426, 284], style: { objectFit: 'contain' }, natural: [1600, 900] },
    ],
  })
  const { shown, omitted } = E.orderStoreFiles({ text: TEXT, visible: (p) => p !== 'lib/i18n.ts', priority: ['components/store/Hero.tsx'] })
  const parts = E.buildElementEditPrompt({
    instruction: 'obrázek nesedí hranami do rámu', nodes: inst.nodes, text: TEXT, oid: frame, click, shown, omitted, locked: ['lib/i18n.ts'],
  })
  assert.match(parts.files, /=== components\/store\/Hero\.tsx ===/)
  assert.match(parts.files, /=== styles\/store\.css ===/)
  assert.match(parts.request, /CLICKED ELEMENT: <div> in components\/store\/Hero\.tsx, lines 3–6 \(inside Hero\)/)
  assert.match(parts.request, /RENDERED INSIDE[^\n]*\n- app\/page\.tsx:8 <section className="py-20">/)
  assert.match(parts.request, /components\/store\/Hero\.tsx is used by: app\/page\.tsx/)
  assert.match(parts.request, /<Hero> is rendered at \(props passed there\):\n- app\/page\.tsx:9 <Hero title="Svíčky pro večery" \/>/)
  assert.match(parts.request, /- <img> \[components\/store\/Hero\.tsx:4\] box 16,16 426×284 natural 1600×900 class="w-3\/4 h-auto object-contain" \{object-fit: contain\}/)
  assert.match(parts.request, /PLATFORM-MANAGED FILES \(never edit[^\n]*lib\/i18n\.ts/)
  assert.match(parts.request, /obrázek nesedí hranami do rámu$/)
  assert.match(parts.request, /<find>/)
})

test('edits: exact match once, indentation-tolerant, ambiguous / missing rejected', () => {
  const canWrite = (p, exists) => (exists ? p !== 'lib/i18n.ts' : p.startsWith('components/store/'))
  const ok = E.applyEditAnswer(TEXT, E.parseEditAnswer(`<reply>Fotka teď vyplní rám.</reply>
<edit path="components/store/Hero.tsx">
<find>
      <img src="/hero.jpg" alt="" className="w-3/4 h-auto object-contain" />
</find>
<replace>
      <img src="/hero.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
</replace>
</edit>
<edit path="components/store/Hero.tsx">
<find>
<div className="relative rounded-store border border-border p-4">
</find>
<replace>
    <div className="relative overflow-hidden rounded-store border border-border aspect-[4/3]">
</replace>
</edit>`), canWrite)
  assert.deepEqual(ok.errors, [])
  const hero = ok.changed['components/store/Hero.tsx']
  assert.match(hero, /\n {4}<div className="relative overflow-hidden rounded-store border border-border aspect-\[4\/3\]">\n {6}<img src="\/hero\.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" \/>/)
  assert.ok(O.parsesCleanly('components/store/Hero.tsx', hero))

  const bad = E.applyEditAnswer(TEXT, E.parseEditAnswer(`<reply>x</reply>
<edit path="app/page.tsx"><find>
      <section</find><replace>      <article</replace></edit>
<edit path="components/store/Hero.tsx"><find>nope</find><replace>x</replace></edit>
<edit path="lib/i18n.ts"><find>export</find><replace>x</replace></edit>
<edit path="components/store/Gone.tsx"><find>a</find><replace>b</replace></edit>
<file path="components/store/New.tsx">export function New() { return null }</file>
<file path="lib/evil.ts">export {}</file>`), canWrite)
  assert.equal(bad.errors.length, 5)
  assert.match(bad.errors[0], /lib\/evil\.ts: you may not write/)
  assert.match(bad.errors.join('\n'), /occurs 2 times/)
  assert.match(bad.errors.join('\n'), /was not found/)
  assert.match(bad.errors.join('\n'), /lib\/i18n\.ts\): you may not edit/)
  assert.match(bad.errors.join('\n'), /no such file/)
  assert.equal(bad.changed['components/store/New.tsx'], 'export function New() { return null }')
})

test('repair loop: a failed edit, then a compile error, then success', async () => {
  const canWrite = (p, exists) => exists || p.startsWith('components/store/')
  const answers = [
    '<reply>a</reply><edit path="components/store/Hero.tsx"><find>does not exist</find><replace>x</replace></edit>',
    '<reply>b</reply><edit path="components/store/Hero.tsx"><find>animate-fade-in</find><replace>animate-slide-up</replace></edit>',
    '<reply>Animace je teď pomalejší.</reply><edit path="styles/store.css"><find>.animate-fade-in { animation: fade-in .4s ease both }</find><replace>.animate-fade-in { animation: fade-in 1.2s ease both }</replace></edit>',
  ]
  const seen = []
  const out = await E.runElementEdit({
    first: 'FIRST',
    text: TEXT,
    canWrite,
    ask: async (messages) => { seen.push(messages.length); return { text: answers[seen.length - 1], stop: 'end_turn' } },
    verify: async (changed) => (changed['components/store/Hero.tsx']?.includes('slide-up') ? 'The page / no longer compiles: unknown utility animate-slide-up' : null),
  })
  assert.equal(out.ok, true)
  assert.equal(out.rounds, 3)
  assert.equal(out.reply, 'Animace je teď pomalejší.')
  assert.deepEqual(Object.keys(out.changed), ['styles/store.css'])
  assert.deepEqual(seen, [1, 3, 5])
})

test('repair loop: refusal, nothing to change, out of rounds, out of time', async () => {
  const base = { first: 'x', text: TEXT, canWrite: () => true, verify: async () => null }
  assert.equal((await E.runElementEdit({ ...base, ask: async () => ({ text: '', stop: 'refusal' }) })).ok, false)
  const none = await E.runElementEdit({ ...base, ask: async () => ({ text: '<reply>To se mění v Nastavení → Platby.</reply>', stop: 'end_turn' }) })
  assert.equal(none.ok, true)
  assert.equal(none.changed, null)
  let calls = 0
  const stuck = await E.runElementEdit({ ...base, ask: async () => { calls++; return { text: '<reply>x</reply><edit path="app/page.tsx"><find>zzz</find><replace>y</replace></edit>', stop: 'end_turn' } } })
  assert.equal(stuck.ok, false)
  assert.equal(calls, 3)
  calls = 0
  await E.runElementEdit({ ...base, timeLeft: () => 10_000, ask: async () => { calls++; return { text: '<edit path="app/page.tsx"><find>zzz</find><replace>y</replace></edit>', stop: 'end_turn' } } })
  assert.equal(calls, 1)
  const timeout = await E.runElementEdit({ ...base, ask: async () => ({ text: '', stop: 'timeout' }) })
  assert.match(timeout.error, /too long/)
})

test('pages compile-checked after a change', () => {
  assert.equal(E.routeOfPage('app/page.tsx'), '/')
  assert.equal(E.routeOfPage('app/about/page.tsx'), '/about')
  assert.equal(E.routeOfPage('app/(shop)/sale/page.tsx'), '/sale')
  assert.equal(E.routeOfPage('app/products/[slug]/page.tsx'), null)
  assert.equal(E.routeOfPage('components/store/Hero.tsx'), null)
  assert.deepEqual(E.pagesToCheck('/products/x', ['components/store/Hero.tsx', 'app/page.tsx', 'app/about/page.tsx']), ['/products/x', '/', '/about'])
})

test('the bridge reports what the merchant sees with every selection', () => {
  const src = B.editorBridgeSource(['https://quantecode.com'])
  const sf = ts.createSourceFile('b.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  assert.equal(sf.parseDiagnostics.length, 0)
  assert.match(src, /function clickContext\(el: Element, all: Element\[\]\)/)
  assert.match(src, /click: clickContext\(el, copies\)/)
  assert.match(src, /naturalWidth, node\.naturalHeight/)
  assert.match(src, /report === true\) report\('select', oid\)/)
  assert.deepEqual(E.CLICK_STYLE_PROPS, B.CLICK_STYLE_PROPS)
})

test('the hover outline follows its element and never sticks after a tap', () => {
  const src = B.editorBridgeSource(['https://quantecode.com'])
  // set only from a real mouse, placed by the per-frame follow loop (scroll / resize)
  assert.match(src, /e\.pointerType !== 'mouse'\) \{ touchUntil = Date\.now\(\) \+ 800; hoverEl = null/)
  assert.match(src, /Date\.now\(\) < touchUntil\) \{ hoverEl = null; return \}/)
  assert.match(src, /const follow = \(\) => \{[\s\S]*place\(hover, h\)[\s\S]*requestAnimationFrame\(follow\)/)
  assert.equal((src.match(/place\(hover, /g) || []).length, 1, 'hover is placed only in the follow loop')
})

test('wiring: Opus 5.5 for Edit, whole store, repair, undo, click context', () => {
  assert.match(read('lib/claude.ts'), /visualEdit: 'claude-opus-5-5'/)
  const ai = read('lib/editor/ai.ts')
  assert.match(ai, /model: MODELS\.visualEdit/)
  assert.doesNotMatch(ai, /temperature/)
  const route = read('app/api/projects/[id]/editor/route.ts')
  assert.match(route, /sanitizeClickContext\(body\?\.click\)/)
  assert.match(route, /orderStoreFiles\(\{ text, visible, priority \}\)/)
  assert.match(route, /PLATFORM_LOCKED_FILES\.has\(p\)/)
  assert.match(route, /runElementEdit\(/)
  assert.match(route, /filterAiStoreFiles\(withTokenClasses\(changed\)\)/)
  assert.match(route, /action === 'ai_undo'/)
  assert.match(route, /prompt: AI_EDIT_PROMPT, forceNew: true/)
  const ui = read('app/(app)/project/[id]/VisualEditor.tsx')
  assert.match(ui, /action: 'ai_edit', instruction, path: pathRef\.current, click/)
  assert.match(ui, /action: 'ai_undo'/)
  assert.match(ui, /onClick={selectParent}[^>]*>Whole block<\/button>/)
})
