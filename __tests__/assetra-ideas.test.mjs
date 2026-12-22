// The ideas on assetradigital.agency are a way into an inquiry: a savings calculator per idea and a
// hand-off into the lead form (owner 2026-12-11). Pure maths in lib/assetra/ideas.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

const { savings, ideaMessage, readNumber, range, fmt, daysWord, WEEKS_PER_MONTH, LIMITS } = await import('../lib/assetra/ideas.ts')
const { aiIdeas } = await import('../content/assetra/ai.ts')
const { leadSource, checkLead } = await import('../lib/assetra/lead.ts')

test('every idea has an honest estimate the calculator can use', () => {
  assert.equal(aiIdeas.items.length, 12)
  for (const it of [...aiIdeas.items, aiIdeas.own]) {
    assert.ok(it.title && it.what && it.task, it.title)
    const [lo, hi] = it.save
    assert.ok(lo > 0 && lo < hi && hi <= 80, `${it.title}: ${lo}–${hi} % (never promise more than 80 %)`)
    assert.ok(it.hours > 0 && it.hours <= LIMITS.hours.max, it.title)
  }
  assert.equal(new Set(aiIdeas.items.map((i) => i.title)).size, 12)
})

test('hours a month = hours a week × people × 52/12 × share', () => {
  const r = savings({ hoursPerWeek: 10, people: 2, rate: 400, save: [40, 60] })
  const monthly = 10 * 2 * WEEKS_PER_MONTH
  assert.equal(r.hoursNow, Math.round(monthly))
  assert.equal(r.hoursLo, Math.round(monthly * 0.4))
  assert.equal(r.hoursHi, Math.round(monthly * 0.6))
  assert.equal(r.czkLo, Math.round((r.hoursLo * 400) / 100) * 100)
  assert.equal(r.czkHi, Math.round((r.hoursHi * 400) / 100) * 100)
  assert.equal(r.daysHi, Math.round((r.hoursHi / 8) * 10) / 10)
})

test('no rate = no money; nonsense input is clamped, never NaN', () => {
  assert.equal(savings({ hoursPerWeek: 5, people: 1, save: [20, 40] }).czkLo, null)
  assert.equal(savings({ hoursPerWeek: 5, people: 1, rate: 0, save: [20, 40] }).czkHi, null)
  const r = savings({ hoursPerWeek: NaN, people: -3, rate: Infinity, save: [90, 10] })
  for (const v of Object.values(r)) assert.ok(v === null || Number.isFinite(v))
  assert.equal(r.hoursLo, 0)
  const big = savings({ hoursPerWeek: 999, people: 99999, save: [20, 40] })
  assert.equal(big.hoursNow, Math.round(LIMITS.hours.max * LIMITS.people.max * WEEKS_PER_MONTH))
})

test('Czech numbers: decimal comma in, non-breaking thousands out', () => {
  assert.equal(readNumber('7,5'), 7.5)
  assert.equal(readNumber(' 12 '), 12)
  assert.ok(Number.isNaN(readNumber('')))
  assert.ok(Number.isNaN(readNumber('-3')))
  assert.ok(Number.isNaN(readNumber('1e9')))
  assert.equal(fmt(12345), '12 345')
  assert.equal(fmt(3.25), '3,3')
  assert.equal(range(26, 39), '26–39')
  assert.equal(range(4, 4), '4')
  assert.equal(daysWord(1), 'pracovní den')
  assert.equal(daysWord(3), 'pracovní dny')
  assert.equal(daysWord(5), 'pracovních dní')
  assert.equal(daysWord(4.9), 'pracovního dne')
})

test('the message names the idea, the inputs and the estimate, and passes the lead check', () => {
  const result = savings({ hoursPerWeek: 8, people: 3, rate: 450, save: [60, 80] })
  const msg = ideaMessage({ idea: 'Vytěžení faktur a objednávek', hoursPerWeek: 8, people: 3, rate: 450, result })
  assert.match(msg, /^Nápad: Vytěžení faktur a objednávek/)
  assert.match(msg, /8 h týdně × 3 lidé/)
  assert.match(msg, /Odhad úspory z kalkulačky: \d+–\d+ h měsíčně \(60–80 % času\)/)
  assert.match(msg, /Kč měsíčně při 450 Kč\/h/)
  const own = ideaMessage({ idea: 'Váš nápad', own: '  párovat\nplatby  ', hoursPerWeek: 2, people: 1, result: savings({ hoursPerWeek: 2, people: 1, save: [20, 50] }) })
  assert.match(own, /Co by AI měla dělat: párovat platby/)
  assert.match(own, /× 1 člověk/)
  assert.doesNotMatch(own, /Kč/)
  const r = checkLead({ jmeno: '', kontakt: 'jana@firma.cz', potreba: 'AI řešení', zprava: msg, web: '', ms: 9000 })
  assert.equal(r.ok && !r.spam && r.lead.zprava.startsWith('Nápad:'), true)
  assert.equal(r.lead.potreba, 'AI řešení')
})

test('leads from the calculator are stored with their own source', () => {
  assert.equal(leadSource('napad'), 'napad')
  assert.equal(leadSource('qgent'), 'qgent')
  assert.equal(leadSource('anything'), 'web')
  assert.equal(leadSource(undefined), 'web')
  const route = readFileSync('app/api/leads/route.ts', 'utf8')
  assert.match(route, /source: leadSource\(/)
})

test('the calculator hands off to the existing lead form, never its own channel', () => {
  const src = readFileSync('app/(site)/_components/ai/IdeasCalc.tsx', 'utf8')
  assert.match(src, /offerPrefill\(\{[^}]*via: 'napad'/)
  assert.doesNotMatch(src, /fetch\(/)
  assert.match(src, /potreba: 'AI řešení'/)
  const form = readFileSync('app/(site)/_components/home/LeadForm.tsx', 'utf8')
  assert.match(form, /if \(p\.zprava\) setZprava\(p\.zprava\)/)
  assert.match(form, /via \? \{ via \}/)
  // one filled accent action in the section: the send button
  assert.equal((src.match(/variant="pri"/g) ?? []).length, 1)
})

test('the calculator styles stay on the website and use tokens only', () => {
  const css = readFileSync('packages/ui/styles/paper.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = css.match(/[^{}]*\.ix-[^{}]*\{[^{}]*\}/g) ?? []
  assert.ok(rules.length > 10)
  for (const r of rules) {
    for (const sel of r.slice(0, r.indexOf('{')).split(',')) if (sel.includes('.ix-')) assert.match(sel.trim(), /\.ad\.hr /, sel)
    assert.doesNotMatch(r, /#[0-9a-f]{3,8}\b/i, r)
  }
})
