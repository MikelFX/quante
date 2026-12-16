// The overview's measured store scores turn into a lead, the ChatGPT business profile is on the
// ChatGPT Ads checklist, and the credit offer copy says exactly what is credited (owner 2026-12-16).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the scores lead to a free measurement of the visitor’s store, in all four languages', () => {
  const ls = src('app/(site)/_components/quante/LiveStores.tsx')
  assert.match(ls, /id="zmerit-obchod"[^>]*action=\{quanteApp\.qgent\}[^>]*method="get"/)
  assert.match(ls, /name="mode" value="speed"/)
  assert.match(ls, /name="url"/)
  assert.match(ls, /href="#zmerit-obchod"/, 'a link right at each score')
  for (const k of ['measureMine', 'measureH', 'measureText', 'measureLabel', 'measureBtn']) {
    assert.equal(ls.match(new RegExp(`\\b${k}: '`, 'g'))?.length, 4, `${k} in cs/en/de/ru`)
  }
  const client = src('app/qgent/QgentSwarmClient.tsx')
  assert.match(client, /q\.get\('mode'\) === 'speed'/)
  assert.match(client, /'\/api\/qgent\/speed'/)
  const route = src('app/api/qgent/speed/route.ts')
  assert.match(route, /if \(!userId\)/, 'signed in only')
  assert.match(route, /rateLimit\(/)
  assert.match(route, /mobileReport\(/)
  assert.doesNotMatch(route, /debit\w*\(|CREDIT_COSTS/, 'free: nothing is charged')
})

test('credit offer copy: no “forever free”, the +% is of the base credits', () => {
  const copy = src('app/(site)/_components/quante/ui-copy.ts')
  assert.doesNotMatch(copy, /navždy|forever|always`|für immer|навсегда/)
  assert.doesNotMatch(copy, /promoTag: [^\n]*(zdarma|free|gratis|бесплатно)/, 'the offer comes with a paid pack')
  assert.equal(copy.match(/promoMore: \(n: number, pct: number, base: number\)/g)?.length, 4)
  assert.equal(copy.match(/promoBar: [^\n]*(základních|base credits|Basis-Credits|базовых)/g)?.length, 4)
  const pricing = src('app/(site)/_components/quante/QuantePricing.tsx')
  assert.match(pricing, /promoMore\(pack\.promoBonus, o\.promo\.percent, pack\.baseCredits\)/)
  const terms = src('app/(marketing)/terms/page.tsx')
  assert.match(terms, /of its base credits/)
  assert.match(terms, /ze základních kreditů balíčku/)
})
