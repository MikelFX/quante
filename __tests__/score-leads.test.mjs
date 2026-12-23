// The overview's measured store scores turn into a lead, the ChatGPT business profile is on the
// ChatGPT Ads checklist, and the credit offer copy says exactly what is credited (owner 2026-12-16).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('a free measurement of the visitor’s store: on the Audit page and in the tool itself', () => {
  const page = src('app/(home)/l/[lang]/audit/page.tsx')
  assert.match(page, /<SiteCheck \/>/)
  assert.match(page, /LINKS\.phoneSpeed/, 'the page leads to the free measurement in the app too')
  assert.match(src('content/home.ts'), /phoneSpeed: appHref\('\/qgent\?mode=speed&lang=en'\)/)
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
  const packs = src('app/(home)/_components/Packs.tsx')
  assert.match(packs, /\+\$\{CREDIT_PROMO\.percent\} % of the pack’s base credits, same price/)
  assert.match(packs, /promoBonusCredits\(p\)/, 'what is credited, counted by the code that credits it')
  assert.match(packs, /isCreditPromoActive\(\)/, 'gone the moment the offer ends')
  assert.doesNotMatch(packs, /forever|for free|gratis/i, 'the offer comes with a paid pack')
  const terms = src('app/(marketing)/terms/page.tsx')
  assert.match(terms, /of its base credits/)
  assert.match(terms, /ze základních kreditů balíčku/)
})
