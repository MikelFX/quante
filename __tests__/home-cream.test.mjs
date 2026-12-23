// The English cream pages of AssetraDigital (app/(home): home, pricing, the tools, agencies) and the bar
// and footer every public page shares (components/cream). Owner's brief 2026-12-22, CLAUDE.md §13zzc + §13zzg.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'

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
const dir = 'app/(home)/_components/'
const cream = 'components/cream/'
const parts = [dir, dir + 'tools/', cream].flatMap((d) => readdirSync(new URL(d, ROOT)).filter((f) => /\.tsx?$/.test(f)).map((f) => d + f))
const TOOL_PAGES = ['studio', 'ads', 'audit', 'edit', 'sandbox', 'agencies']
/** Source without comments: what can reach the page. */
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1')
const pages = ['app/(home)/l/[lang]/page.tsx', 'app/(home)/l/[lang]/pricing/page.tsx', ...TOOL_PAGES.map((t) => `app/(home)/l/[lang]/${t}/page.tsx`), 'app/(home)/layout.tsx', 'content/home.ts', 'content/home-links.ts', 'content/tools.ts', ...parts]
const SHEETS = ['app/(home)/home.css', 'app/(home)/tools.css', 'packages/ui/styles/cream.css']
/** A selector list split at its top-level commas, never inside :is(…). */
const split = (sel) => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = '' } else cur += ch } return [...out, cur].map((x) => x.trim()).filter(Boolean) }
const H = await import('../content/home.ts')
const { CREDIT_COSTS, AGENCY_MONTHLY_USD } = await import('../lib/config.ts')
const { CREDIT_PACKS, packStandardCredits } = await import('../lib/credit-packs.ts')
const { QADS_GENERATOR_CREDIT_COSTS } = await import('../lib/qads/pricing.ts')
const { AGENT_TILES } = await import('../lib/qgent/swarm/tiles.ts')
const D = await import('../lib/domains.ts')
const { LEAD_NEEDS } = await import('../lib/assetra/lead.ts')

test('the words keep the brief: nothing unproven, no company form, no old names, no numbering', () => {
  for (const f of pages) {
    const s = bare(read(f))
    for (const no of [/no (credit )?card/i, /real stores/i, /s\.r\.o/i, /\bIČO?\b|\bDIČ\b/, /\bVAT\b/, /Prague|Praha/i, /\bHrana\b/i, /\b0[1-9] [—–-] /, /formerly/i, /our team/i, /★/, /trusted by/i]) {
      assert.doesNotMatch(s, no, `${f}: ${no}`)
    }
    // the old product names may stay in addresses and imports, never between tags or in the copy
    for (const m of s.matchAll(/>([^<>{}]*\b(Quante|Qads|Qgent|Qdit|Qbox|Qscan)\b[^<>{}]*)</g)) assert.fail(`${f}: ${m[1]}`)
  }
  assert.doesNotMatch(JSON.stringify([H.TOOLS.map((t) => [t.name, t.line, t.text, t.cta]), H.PLANS, H.NEXT, H.AGENCY, H.FAQ, H.SAMPLES.map((s) => [s.name, s.look])]), /Quante|Qads|Qgent|Qdit|Qbox|Qscan/)
  assert.match(read(cream + 'Footer.tsx') + read(cream + 'words.ts'), /built on our software/i)
})

test('every number comes from the code that charges it', () => {
  assert.equal(H.COST.store, CREDIT_COSTS.generate)
  assert.equal(H.COST.audit, CREDIT_COSTS.qgent_swarm)
  assert.equal(H.COST.free, CREDIT_COSTS.welcome_grant)
  assert.equal(H.COST.adPhoto, QADS_GENERATOR_CREDIT_COSTS.imagePerVariant)
  assert.deepEqual(H.PACKS.map((p) => p.credits), CREDIT_PACKS.map((p) => packStandardCredits(p)))
  assert.equal(H.AGENCY.price, AGENCY_MONTHLY_USD)
  // „Enough for a first store and two edits.“
  assert.equal(H.COST.store + 2 * H.COST.edit, H.COST.free)
  // the coin on the pictures says 12: a new grant needs a new render (public/home/coin.webp, og.jpg)
  assert.equal(H.COST.free, 12)
})

test('the example report agrees with its verdict', () => {
  const ids = AGENT_TILES.map((t) => t.id)
  assert.equal(ids.length, 20)
  for (const id of Object.keys(H.REPORT)) assert.ok(ids.includes(id), id)
  assert.match(read(dir + 'Audit.tsx'), /AGENT_TILES\.length - issues\.length/)
})

test('the packages are the ones the owner picked and lead to the inquiry form', () => {
  assert.deepEqual(H.PLANS.map((p) => [p.name, p.price]), [['Starter', '14 990'], ['Growth', '49 990'], ['Scale', '89 990']])
  for (const p of H.PLANS) assert.ok(LEAD_NEEDS.includes(p.need), p.need)
})

test('sample stores are called samples, never customers', () => {
  assert.match(read(dir + 'Stores.tsx') + read(dir + 'SellerTabs.tsx'), /Sample stores, made with our own Studio[^<]*They are not customers/)
  assert.match(read(dir + 'Ads.tsx'), /AI-generated/)
})

test('the stylesheet stays inside .cm, keyframes are cm-, reduced motion is still', () => {
  const css = SHEETS.map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const block of css.split('}')) {
    const sel = block.split('{').slice(0, -1).pop()?.trim()
    if (!sel || sel.startsWith('@') || /^(from|to|[\d.]+%)/.test(sel)) continue
    for (const part of split(sel)) assert.match(part, /^(html:not\(\[data-motion="off"\]\) )?(\.cm\b|\.cm-|html:has\(\.cm\))/, part)
  }
  for (const k of css.matchAll(/@keyframes\s+([\w-]+)/g)) assert.match(k[1], /^cm-/)
  const used = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))
  const known = new Set([...(css + parts.map(read).join('') + read('app/(home)/layout.tsx') + read('app/layout.tsx')).matchAll(/['"]?(--[\w-]+)['"]?\s*:/g)].map((m) => m[1]))
  for (const v of used) assert.ok(known.has(v) || read('packages/ui/fonts.ts').includes(`variable: '${v}'`), `undefined ${v}`)
  for (const f of SHEETS) {
    const s = read(f).replace(/\/\*[\s\S]*?\*\//g, '')
    if (s.includes('animation:')) assert.ok(s.indexOf('animation:') > s.indexOf('prefers-reduced-motion: no-preference') && s.includes('prefers-reduced-motion: no-preference'), `${f}: motion only where it is welcome`)
  }
})

test('pictures exist and stay light', () => {
  const src = pages.map(read).join('\n') + SHEETS.map(read).join('\n') + read('app/(home)/metadata.ts')
  const files = new Set([...src.matchAll(/\/home\/[\w./-]+\.(?:webp|svg|png|jpg)/g)].map((m) => m[0]))
  assert.ok(files.size > 8)
  for (const f of files) {
    assert.ok(existsSync(new URL('public' + f, ROOT)), f)
    assert.ok(statSync(new URL('public' + f, ROOT)).size < 160_000, `${f} is heavy`)
  }
})

test('the phones run a store: rendered body, live screen, still for whoever wants it still', async () => {
  const { PHONES, FLAT } = await import('../app/(home)/_components/phones.ts')
  const phone = read(dir + 'Phone.tsx')
  const css = read('app/(home)/home.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const webp = (f) => { const b = readFileSync(new URL(`public/home/run/${f}.webp`, ROOT)); return b.toString('latin1', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] }
  for (const [id, p] of [...Object.entries(PHONES), ['flat', { crop: FLAT }]]) {
    for (const f of id === 'flat' ? ['flat-body'] : [`${id}-body`, `${id}-page`, `${id}-bar`]) {
      const at = new URL(`public/home/run/${f}.webp`, ROOT)
      assert.ok(existsSync(at), f)
      assert.ok(statSync(at).size < 130_000, `${f} is heavy`)
    }
    // the screen is set into the render by these numbers: a new crop without a new render shifts it off the glass
    const [w, h] = webp(`${id}-body`)
    assert.ok(Math.abs(w / h - p.crop[2] / p.crop[3]) < 0.004, `${id}: crop and render differ`)
    if (id === 'flat') continue
    const [pw, ph] = webp(`${id}-page`)
    assert.ok(Math.abs((ph / pw) * 390 - p.page) < 2, `${id}: page height`)
    for (const s of p.stops) assert.ok(s + 736 <= p.page + 1, `${id}: stop ${s} runs past the page`)
    const seen = p.tap[1] - p.stops[2] // the tapped button is on the screen, under the header
    assert.ok(seen > 40 && seen < 660, `${id}: tap at ${seen}`)
  }
  for (const part of ['status', 'island', 'home', 'cm-ph-glass', 'data-clock']) assert.ok(phone.includes(part), part)
  assert.doesNotMatch(phone, /stores\.|https?:/, 'no address on the screen')
  assert.match(css, /\.cm-ph :is\(\.page, \.tap, \.after, \.bar b\) \{ animation: cm-tour [^}]*paused/)
  assert.match(css, /\.cm-ph\[data-live\][^{]*\{ animation-play-state: running/)
  assert.ok(css.indexOf('cm-tour 1') > css.indexOf('prefers-reduced-motion: no-preference'))
})

test('links into pages that speak four languages ask for English', () => {
  for (const k of ['start', 'studio', 'ads', 'audit', 'phoneSpeed', 'sandbox', 'custom', 'contact']) assert.match(H.LINKS[k], /[?&]lang=en/, k)
  // the shared bar and footer hand on the language the visitor reads (English on app/(home))
  const foot = read(cream + 'Footer.tsx')
  assert.match(foot, /const l = `\?lang=\$\{lang\}`/)
  for (const p of ['/custom', '/web-eshop', '/produkty', '/founders', '/agents', '/obchodni-podminky', '/ochrana-osobnich-udaju']) assert.ok(foot.includes(`Href('${p}' + l)`), p)
})

test('old menu addresses lead somewhere, the former homepage has its own', () => {
  assert.equal(D.OLD_ADDRESSES['/agenti'], '/agents')
  assert.equal(D.OLD_ADDRESSES['/contact'], '/custom#kontakt')
  assert.equal(D.OLD_ADDRESSES['/agencies'], undefined, 'a page of its own')
  for (const t of TOOL_PAGES) assert.ok(existsSync(new URL(`app/(home)/l/[lang]/${t}/page.tsx`, ROOT)), t)
  assert.ok(existsSync(new URL('app/(site)/(web)/l/[lang]/custom/page.tsx', ROOT)))
  assert.ok(!existsSync(new URL('app/(site)/(web)/l/[lang]/page.tsx', ROOT)))
})
