// One price list for the websites and stores we build (owner 2026-12-23): the same packages and monthly
// plans on /pricing and /web-eshop, and nowhere a sentence that forgets a subscription.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const p = specifier.slice(2)
      return nextResolve(new URL(/\.[a-z]+$/.test(p) ? p : `${p}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && !specifier.endsWith('.json') && context.parentURL?.endsWith('.ts')) return nextResolve(`${specifier}.ts`, context)
    return nextResolve(specifier, context)
  },
})
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const S = await import('../content/assetra/site.ts')
const H = await import('../content/home.ts')
const T = await import('../content/tools.ts')
const C = await import('../lib/config.ts')
const { ROWS_CLIENT } = await import('../content/assetra/i18n/client-rows.ts')

test('both pages read the same packages and monthly plans', () => {
  assert.deepEqual(H.PLANS.map((p) => [p.id, p.price]), S.buildPackages.map((p) => [p.id, p.price]))
  assert.deepEqual(H.PLANS.map((p) => !!p.hot), S.buildPackages.map((p) => p.hot))
  // „Up to 20 products“ in the words = the number in the data
  for (const p of S.buildPackages) if (p.products) assert.ok(H.PLANS.find((x) => x.id === p.id).items.includes(`Up to ${p.products} products`), p.id)
  // the same contents in Czech and English, line for line
  const en = new Map(ROWS_CLIENT.map((r) => [r[0], r[1]]))
  for (const p of S.buildPackages) assert.deepEqual(p.items.map((x) => en.get(x)), H.PLANS.find((x) => x.id === p.id).items, p.id)
  assert.equal(S.pricing.oneOff.eshop, S.buildPackages[0].price)
  assert.deepEqual(H.MONTHLY.plans.map((p) => p.price), S.pricing.subscription.plans.map((p) => p.monthly))
  assert.deepEqual(H.MONTHLY.plans.map((p) => p.total), S.pricing.subscription.plans.map((p) => S.subscriptionTotal(p.monthly)))
  assert.match(read('app/(site)/_components/home/Pricing.tsx'), /buildPackages\.map/)
  for (const f of ['app/(home)/_components/BuildPlans.tsx', 'app/(home)/_components/Pricing.tsx', 'app/(home)/l/[lang]/pricing/page.tsx', 'app/(site)/_components/home/Pricing.tsx', 'content/home.ts']) {
    assert.doesNotMatch(read(f), /\b\d\d 9[09]0\b|\b2 490\b/, `${f}: a price is typed`)
  }
})

test('„No subscription“ is said only about the one-time way', () => {
  const src = read('app/(home)/_components/BuildPlans.tsx')
  const at = src.search(/<p className="ok"><Tick \/>(\{t\(')?No subscription/)
  assert.ok(at > src.indexOf('id="pay-once"') && at < src.indexOf('id="pay-monthly"'))
  assert.doesNotMatch(read('app/(home)/_components/Pricing.tsx'), /subscription|lock-in/i)
  const web = read('app/(site)/_components/home/Pricing.tsx')
  assert.ok(web.indexOf('Bez předplatného') > web.indexOf('subscriptionTotal(p.monthly'))
  assert.match(src, /(MONTHLY|monthly)\.terms/)
})

test('every subscription is listed wherever subscriptions are listed', () => {
  const ids = H.SUBSCRIPTIONS.map((x) => x.id)
  assert.deepEqual(ids, ['hosting', 'agency', 'built-web', 'built-eshop'])
  const say = H.FAQ.find((f) => f.id === 'sub').a
  for (const x of H.SUBSCRIPTIONS) assert.ok(say.includes(x.price), x.id)
  assert.ok(H.SUBSCRIPTIONS[0].price.startsWith(String(C.HOSTING_MONTHLY_USD)) && H.SUBSCRIPTIONS[1].price.startsWith(String(C.AGENCY_MONTHLY_USD)))
  assert.deepEqual(T.PRICE_LIST.find((g) => g.tool === 'Subscriptions').rows.map((r) => r[1]), H.SUBSCRIPTIONS.map((x) => x.price))
  // Pro can't be ordered: it is announced as such and never sold in the list
  assert.equal(C.PRO_PLAN.forSale, false)
  assert.ok(say.includes(H.PRO_NOTE) && /can’t order it yet/.test(H.PRO_NOTE))
  assert.doesNotMatch(JSON.stringify(H.FAQ) + read('app/(marketing)/refund/page.tsx'), /only subscriptions?\b/i)
})
