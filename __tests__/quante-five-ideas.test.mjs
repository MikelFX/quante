// The overview after the owner's five ideas (2026-12-21): a hero loop brief → store, the store cards
// as brief ↔ store, an agency section with the batch, the questions above the closing call to action,
// the January strip — and the hydration error #418 that turned <html lang> to „en“ on quantecode.com/.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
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
const config = await import('../lib/config.ts')
const packs = await import('../lib/credit-packs.ts')
const { schedule, stateAt, stillFrame } = await import('../lib/agency-batch.ts')
const { stripKind, stripSeats, FOUNDERS_STRIP } = await import('../lib/quante-strip.ts')
const { quanteFaq, homeFaq, HOME_FAQ_IDS } = await import('../content/assetra/quante-faq.ts')
const { FOUNDER_COPY } = await import('../lib/founders/copy.ts')
const { followsLang } = await import('../lib/domains.ts')
const LANGS = ['cs', 'en', 'de', 'ru']
const C = 'app/(site)/_components/quante/'

test('#418: the Qscan bar is decided after mount, never during the pre-render of /l/<lang>/quante', () => {
  const src = read('app/(site)/_components/qscan-offer/QscanOffer.tsx')
  // The variant is pre-rendered at /l/cs/quante (reads as /quante) and hydrated at / — anything that
  // renders from the path during the first render differs between server and browser.
  assert.match(src, /const \[mounted, setMounted\] = useState\(false\)/)
  assert.match(src, /setMounted\(true\)/)
  assert.match(src, /return mounted && quante \? <Offer/)
})

test('hero loop: our own render, four languages, light files, a poster first', () => {
  for (const l of LANGS) {
    for (const [f, max] of [[`loop-${l}.mp4`, 700_000], [`loop-${l}-m.mp4`, 450_000], [`loop-${l}.webp`, 60_000]]) {
      const p = new URL(`public/quante/hero/${f}`, ROOT)
      assert.ok(existsSync(p), f)
      assert.ok(statSync(p).size < max, `${f} stays light`)
    }
  }
  const loop = read(`${C}HeroLoop.tsx`)
  assert.match(loop, /preload="none"/)
  assert.match(loop, /muted loop playsInline/)
  assert.match(loop, /prefers-reduced-motion: reduce/)
  assert.match(loop, /dataset\.motion === 'off'/)
  assert.match(loop, /saveData/)
  assert.match(loop, /IntersectionObserver/, 'plays only on screen')
  assert.match(loop, /aria-pressed=\{paused\}/, 'a way to pause moving content')
  for (const l of LANGS) assert.ok(loop.includes(`  ${l}: { tag:`), l)
  assert.doesNotMatch(loop, /higgsfield/i)
  // The field stays the main thing: the loop sits above it, the question and the brief are unchanged.
  const hp = read(`${C}HeroPrompt.tsx`)
  assert.ok(hp.indexOf('<HeroLoop') < hp.indexOf('name="brief"'))
  assert.ok(hp.includes('Co budete prodávat a komu?') && hp.includes('name="brief"'))
  // The brief in the loop is the Maison Sève brief of the store card and the hero chip.
  const seve = read(`${C}LiveStores.tsx`).match(/id: 'seve'[^\n]*brief: '([^']+)'/)[1]
  assert.ok(hp.includes(seve))
})

test('files under a Quante path are served, never rewritten to a language variant', () => {
  // public/quante/*.mp4 went through proxy.ts (its matcher skips only images) and came back as the 404 page
  for (const f of ['/quante/hero/loop-cs.mp4', '/quante/hero/loop-ru-m.mp4', '/quante/hlina-mlha.mp4']) {
    assert.equal(followsLang(f, 'app'), false, f)
    assert.equal(followsLang(f, 'shared'), false, f)
  }
  for (const page of ['/', '/quante', '/quante/qads', '/quante/pro-agentury']) assert.equal(followsLang(page, 'app'), true, page)
})

test('store cards: brief ↔ store, only the handle takes the pointer', () => {
  const ls = read(`${C}LiveStores.tsx`)
  assert.match(ls, /role="slider"/)
  for (const a of ['aria-valuemin={0}', 'aria-valuemax={100}', 'aria-valuenow={ba}', 'aria-valuetext={value(ba)}']) assert.ok(ls.includes(a), a)
  for (const k of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp']) assert.ok(ls.includes(k), k)
  assert.match(ls, /setPointerCapture/)
  // the brief shown is the card's own brief (the one „Postavit podobný“ sends), real text in the page
  assert.match(ls, /<BriefShot brief=\{s\.brief\}/)
  assert.match(ls, /<q>\{brief\}<\/q>/)
  // HLÍNA is drawn, not generated: no before/after for it
  assert.match(ls, /s\.url && s\.id !== 'hlina' \? \(\s*<BriefShot/)
  for (const l of LANGS) assert.ok(new RegExp(`sliderValue: \\(p: number\\) =>`).test(ls), l)
  const css = read('app/(site)/site.css')
  const knob = css.match(/\.ad \.q-ls-knob\{[^}]*\}/)[0]
  assert.match(knob, /touch-action:none/)
  assert.doesNotMatch(css.match(/\.ad \.q-ls-brief\{[^}]*\}/)[0], /touch-action/)
  assert.match(css, /\.ad \.q-ls-brief\{[^}]*pointer-events:none/)
})

test('agency batch: numbers from config, never more than the concurrency at once, no price', () => {
  const n = config.AGENCY_BATCH_SIZE, k = config.AGENCY_BATCH_CONCURRENCY
  const plan = schedule(n, k)
  assert.equal(plan.length, n)
  const end = Math.max(...plan.map((p) => p.end))
  for (let t = 0; t <= end; t += 50) {
    const building = plan.filter((p) => stateAt(p, t) === 'building').length
    assert.ok(building <= k, `at ${t} ms ${building} build at once`)
  }
  assert.ok(plan.every((p) => stateAt(p, end) === 'done'))
  // the still frame shows every place busy and some done, some waiting
  const s = stillFrame(plan)
  const at = (st) => plan.filter((p) => stateAt(p, s) === st).length
  assert.equal(at('building'), k)
  assert.ok(at('done') > 0 && at('queued') > 0)

  const ui = read(`${C}AgencyBatch.tsx`)
  assert.match(ui, /AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE \} from '@\/lib\/config'/)
  assert.match(ui, /href=\{agencyHref\(locale\)\}/)
  assert.doesNotMatch(ui, /AGENCY_MONTHLY_USD|AGENCY_ANNUAL_USD|USD|\$\{?\d/, 'the price lives on the Agency page (owner 2026-12-16)')
  const code = ui.split('\n').filter((l) => !/^\s*(\/\/|\/\*\*|\*)/.test(l)).join('\n')
  assert.doesNotMatch(code, /\b20\b|\b5\b/, 'never a typed batch size')
  // every promise is a line of the plan
  const plan_ = read('lib/agency-plan.ts')
  for (const line of ['Batch generation', 'Store generations without credits', 'white-label', 'hosting for every store']) assert.ok(plan_.includes(line), line)
  for (const l of LANGS) assert.ok(ui.includes(`  ${l}: {`), l)
  const run = read(`${C}AgencyBatchRun.tsx`)
  assert.match(run, /prefers-reduced-motion: reduce/)
  assert.match(run, /IntersectionObserver/)
  assert.match(run, /aria-hidden="true"/)
  const ov = read(`${C}QuanteOverview.tsx`)
  assert.match(ov, /<AgencyBatch locale=\{locale\} num="04" \/>/)
  assert.ok(ov.indexOf('id="obchody"') < ov.indexOf('<AgencyBatch') && ov.indexOf('<AgencyBatch') < ov.indexOf('<QuanteNews'))
})

test('questions on the overview: six from the one FAQ source, JSON-LD once, right above the closing call', () => {
  assert.equal(HOME_FAQ_IDS.length, 6)
  for (const l of LANGS) {
    const all = quanteFaq(l).map((f) => f.id)
    assert.deepEqual(homeFaq(l).map((f) => f.id), [...HOME_FAQ_IDS], l)
    for (const id of HOME_FAQ_IDS) assert.ok(all.includes(id), `${l} ${id}`)
  }
  for (const need of ['faq-kredity', 'faq-zip', 'faq-hosting', 'faq-domena']) assert.ok(HOME_FAQ_IDS.includes(need), need)
  const ov = read(`${C}QuanteOverview.tsx`)
  assert.match(ov, /<QuanteFaq locale=\{locale\} num=\{news\.length \? '06' : '05'\} \/>/)
  assert.ok(ov.indexOf('<QuanteFaq') < ov.indexOf('paths-sec mod-end'))
  const faq = read(`${C}QuanteFaq.tsx`)
  assert.equal((faq.match(/application\/ld\+json/g) || []).length, 1)
  // the pricing keeps the „≈ stores“ answer as its fine print, linked from the table header
  const pr = read(`${C}QuantePricing.tsx`)
  assert.match(pr, /<span id="faq-eshopy">\{storesWhy\}<\/span>/)
  assert.match(pr, /href="#faq-eshopy"/)
  assert.doesNotMatch(pr, /<details/)
})

test('January strip: starts when the holiday offer ends, invites founders, no discount, no countdown', () => {
  assert.equal(FOUNDERS_STRIP.startsAt, packs.CREDIT_PROMO.endsAt)
  assert.equal(stripKind(new Date('2026-12-21T12:00:00Z')), 'promo')
  assert.equal(stripKind(new Date('2026-12-31T22:59:59Z')), 'promo')
  assert.equal(stripKind(new Date('2026-12-31T23:00:00Z')), 'founders')
  assert.equal(stripKind(new Date('2027-01-20T09:00:00Z')), 'founders')
  assert.equal(stripKind(new Date('2027-01-31T23:00:00Z')), null)
  assert.equal(stripKind(new Date('2026-11-01T00:00:00Z')), null)
  // seats come from GET /api/founders; nothing shows when the program is not set up or full
  assert.deepEqual(stripSeats({ setUp: true, seats: 20, left: 17, full: false, perkMonths: 3 }), { seats: 20, left: 17, perkMonths: 3 })
  assert.equal(stripSeats({ setUp: false, seats: 20, left: 20, full: false }), null)
  assert.equal(stripSeats({ setUp: true, seats: 20, left: 0, full: true }), null)
  assert.equal(stripSeats({ setUp: true, seats: 20, left: 25 }), null)
  assert.equal(stripSeats(null), null)
  const bar = read(`${C}PromoBar.tsx`)
  assert.match(bar, /fetch\('\/api\/founders'/)
  assert.match(bar, /if \(kind === 'founders' && seats\)/)
  const founders = bar.slice(bar.indexOf("if (kind === 'founders'"))
  assert.doesNotMatch(founders, /PromoCountdown|percent/, 'no countdown, no discount')
  for (const l of LANGS) {
    const fc = FOUNDER_COPY[l]
    const s = fc.strip(20, 3)
    assert.doesNotMatch(s, /%|sleva|discount|Rabatt|скидк/i, l)
    assert.ok(s.includes('20'), l)
    assert.ok(fc.stripTag && fc.stripClose, l)
    assert.doesNotMatch(fc.strip(20, 0), /hosting|Hosting|хостинг/, `${l}: no perk sentence when there is no perk`)
  }
})
