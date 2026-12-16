// The Quante overview after the owner's review (2026-12-09, CLAUDE.md §13zj): a headline that is
// readable from the first frame, chrome on the main headline only, a corner consent panel, the hero
// field → /start, one sample store through every demo, live stores instead of the agents strip,
// and what the free credits cover — computed from the code that charges.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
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
const F = await import('../lib/free-credits.ts')
const P = await import('../content/assetra/quante-pricing.ts')
const { CREDIT_COSTS, USD_CZK_APPROX } = await import('../lib/config.ts')
const { computeGeneratorCost, TIKTOKER_LAUNCH } = await import('../lib/qads/pricing.ts')
const O = await import('../lib/onboarding/model.ts')
const { consentCopy } = await import('../lib/marketing-pixel.ts')

test('free credits: every number comes from the charging code', () => {
  const f = F.freeCredits
  assert.equal(f.credits, CREDIT_COSTS.welcome_grant)
  assert.equal(f.store.cost, CREDIT_COSTS.generate)
  assert.equal(f.store.edits, Math.floor((f.credits - f.store.cost) / CREDIT_COSTS.iterate))
  // The photos really fit, and one more would not.
  const photos = (n) => computeGeneratorCost({ outputTypes: ['image'], formats: ['9:16'], variantsPerFormat: n, videoDurationSeconds: 0 }).totalCredits
  assert.ok(f.photos >= 1)
  assert.ok(photos(1) + (f.photos - 1) * (photos(2) - photos(1)) <= f.credits)
  assert.ok(photos(1) + f.photos * (photos(2) - photos(1)) > f.credits)
  const video = (q) => computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: F.FREE_VIDEO_SECONDS, videoQuality: q }).totalCredits
  assert.equal(f.preview.cost, video('preview'))
  assert.equal(f.final.cost, video('final'))
  assert.equal(f.preview.fits, f.preview.cost <= f.credits)
  assert.equal(f.final.fits, f.final.cost <= f.credits)
})

test('free credits: a note per goal in both languages, with the real numbers', () => {
  for (const goal of ['new', 'scan', 'ads', 'qgent']) {
    for (const locale of ['cs', 'en']) {
      const s = F.freeNote(goal, locale)
      assert.ok(s.length > 20 && s.length < 200, `${goal} ${locale}`)
      assert.ok(s.includes(String(F.freeCredits.credits)), `${goal} ${locale}: ${s}`)
    }
  }
  assert.ok(F.freeNote('ads', 'cs').includes(String(F.freeCredits.photos)))
  if (!F.freeCredits.final.fits) assert.ok(F.freeNote('ads', 'cs').includes(String(F.freeCredits.final.cost)))
  assert.ok(!/[ěščřžů]/i.test(F.freeNote('ads', 'en')))
  // The journey steps on the overview and the goal cards in /start both print it.
  assert.ok(read('app/(site)/_components/quante/QuanteOverview.tsx').includes('freeNote('))
  assert.ok(read('app/start/StartClient.tsx').includes('freeNote('))
})

test('pricing: approximate CZK from one dated rate; no expired launch offer in the copy', () => {
  assert.ok(USD_CZK_APPROX.rate > 15 && USD_CZK_APPROX.rate < 35)
  assert.match(USD_CZK_APPROX.asOf, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(Number(P.approxCzk(100).replace(/\D/g, '')), Math.round((100 * USD_CZK_APPROX.rate) / 10) * 10)
  for (const pack of P.quantePricing.packs) assert.ok(pack.czk, pack.name ?? 'pack')
  if (Date.parse(TIKTOKER_LAUNCH.endsAt) < Date.now()) {
    const all = JSON.stringify([P.quantePricing, P.quantePricingEn, P.moduleCosts, P.moduleCostsEn])
    assert.ok(!/bez marže|at cost until|27\. 11\. 2026/i.test(all))
  }
  const ui = read('app/(site)/_components/quante/QuantePricing.tsx')
  assert.ok(ui.includes('pz-free') && ui.includes('quanteFree'))
})

test('hero: the headline is formed from the first frame and its text is never hidden', () => {
  assert.match(read('packages/ui/components/primitives.tsx'), /scene="hero" formed/)
  const engine = read('app/qads/liquid/engine.ts')
  assert.match(engine, /FORMED_T/)
  assert.match(engine, /!this\.formed \? fillAt/)
  const css = read('packages/ui/styles/liquid.css')
  for (const line of css.split('\n')) {
    if (!line.includes('html[data-qlq]') || line.trim().startsWith('/*') || !line.includes('{')) continue
    for (const sel of line.split('{')[0].split(',')) {
      if (sel.includes('html[data-qlq]')) assert.ok(sel.includes(':not([data-formed])'), sel.trim())
    }
  }
})

test('chrome only on the main headline: section titles of the Quante pages are flat', () => {
  for (const f of ['QuanteOverview', 'QuantePricing', 'ModulePage', 'AgentGrid']) {
    const src = read(`app/(site)/_components/quante/${f}.tsx`)
    for (const m of src.matchAll(/<SectionTitle\b([^>]*)>/g)) {
      if (/as="h1"/.test(m[1])) continue
      assert.ok(m[1].includes('liquid={false}'), `${f}: ${m[0]}`)
    }
  }
})

test('overview: sign-up is the filled button, the hero has the live field, agents strip moved to /qbox', () => {
  const src = read('app/(site)/_components/quante/QuanteOverview.tsx')
  // Round 3 (owner 2026-12-11): at most one green action per screen — the hero's sign-up is glass,
  // the brief field's „Postavit obchod“ is the one action that is picked out.
  const start = src.indexOf('href={quanteApp.start} variant="gl"')
  const browse = src.indexOf('href="#moduly"')
  assert.ok(start > 0 && browse > start)
  assert.ok(!/href="#moduly"[^>]*variant="pri"/.test(src))
  assert.ok(src.includes('<HeroPrompt') && src.includes('<LiveStores'))
  assert.ok(!src.includes('AgentNumbers') && !src.includes('ParticleZone'))
  assert.ok(!existsSync(new URL('app/(site)/_components/quante/AgentNumbers.tsx', ROOT)))
  assert.ok(read('app/qbox/QboxClient.tsx').includes('<QboxAgentNumbers'))
  // One walk through the modules, each demo telling one store's story (owner 2026-12-10: the
  // modules were presented three times — cards, steps 01–06 and goal cards).
  assert.ok(src.includes('<QuanteJourney'))
  assert.match(src, /<ModuleVisual[^>]*\bstory\b/)
  assert.ok(!src.includes('<ModuleCard') && !src.includes('QuanteStart') && !src.includes('id="propojeni"'))
  assert.ok(!existsSync(new URL('app/(site)/_components/quante/QuanteStart.tsx', ROOT)))
})

test('hero field → /start opens on the filled brief', () => {
  const hp = read('app/(site)/_components/quante/HeroPrompt.tsx')
  assert.ok(hp.includes('name="brief"') && hp.includes('name="goal"') && hp.includes("'new'") && hp.includes("'scan'"))
  // „Mám e-shop“: the store's address → Qscan through /start, or straight to the 20 agents.
  assert.ok(hp.includes('name="url"') && hp.includes("formAction={appHref('/qgent')}"))
  assert.equal(O.startStep({ persona: null, goal: 'scan' }, true), 2)
  assert.equal(O.asBrief('  Keramika  '), 'Keramika')
  assert.equal(O.asBrief(undefined), '')
  assert.ok(O.asBrief('x'.repeat(5000)).length <= 2000)
  assert.equal(O.startStep({ persona: null, goal: 'new' }, true), 2)
  assert.ok(read('app/start/page.tsx').includes('initialBrief'))
})

test('stores: HLÍNA sample next to the generated Axiom and Maison Sève, honest fine print, registry stores after', () => {
  const src = read('app/(site)/_components/quante/LiveStores.tsx')
  assert.ok(src.includes('/api/agent/v1/shops'))
  assert.ok(src.includes('https://axiom.stores.quantecode.com') && src.includes('https://maison-s-ve.stores.quantecode.com'))
  for (const id of ['axiom', 'seve']) for (const kind of ['page', 'phone']) {
    assert.ok(existsSync(new URL(`public/quante/stores/${id}-${kind}.webp`, ROOT)), `${id}-${kind}`)
  }
  // since 2026-12-16 (§13zv) Mamut, Kōen and Ardmore & Black join them — tested in quante-stores-news.test.mjs
  // Three different worlds (owner 2026-12-11): light ceramics (the sample the modules walk through),
  // dark tech, luxury perfume — HLÍNA is drawn and labelled a sample, never linked as a store.
  assert.ok(src.includes('<StorePreview id="hlina"') && /id: 'hlina'[^}]*url: null/.test(src))
  assert.ok(src.includes('Nejsou to obchody zákazníků') && src.includes('not customers’ stores'))
  assert.ok(src.includes('Živý obchod') && src.includes('Live store'))
})

test('consent: a corner panel with a short question for phones, both answers equal', () => {
  for (const l of ['cs', 'en']) assert.ok(consentCopy(l).short.length <= 70, l)
  const ui = read('components/consent/MarketingConsent.tsx')
  assert.ok(ui.includes('className="q-cc"') && ui.includes('q-cc-btns'))
  const css = read('app/globals.css')
  const block = css.slice(css.indexOf('.q-cc'))
  assert.match(block, /\.q-cc\s*\{[^}]*position:\s*fixed[^}]*right:/)
  assert.ok(!/\.q-cc\s*\{[^}]*left:\s*50%/.test(block), 'not centred over the hero')
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(block.slice(0, block.indexOf('}', block.lastIndexOf('.q-cc')))), 'tokens only')
})
