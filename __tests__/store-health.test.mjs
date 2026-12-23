// "Ready to sell?" on Admin's home (lib/store-health.ts): when a step is done, what it says
// while it is not, and that its button opens the very place where it gets done.
// Usage: node --test __tests__/store-health.test.mjs  (npm run test:store-health)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { computeStoreHealth, missingBusinessInfo } = await import('../lib/store-health.ts')
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const EMPTY = { merchant: null, payments: null, shipping: null, products: null, hasStore: false, deployment: null, emailTestSentAt: null }
const merchant = {
  name: 'Nova Coffee Ltd.', taxId: '12345678', vatId: 'CZ12345678', vatRegistered: true, country: 'CZ', street: 'Main St 1',
  city: 'Prague', postalCode: '11000', email: 'info@novacoffee.example', phone: '', bankAccount: '', responsiblePerson: '',
}
const payments = { providers: [], cod: { enabled: false, fee: 0 }, bankTransfer: { enabled: true, qr: true } }
const shipping = { methods: [{ id: 'zasilkovna', label: 'Packeta', price: 79 }], pickupEnabled: false, freeShippingFrom: 0 }
const products = [{ id: '1', name: 'Espresso', price: 89, images: ['x.jpg'], available: true, slug: 'espresso' }]
const FULL = { merchant, payments, shipping, products, hasStore: true, deployment: { status: 'ready', domain: 'foo.stores.test', customDomain: null, customDomainVerified: false }, emailTestSentAt: '2026-12-22T10:00:00Z' }

const step = (input, id) => computeStoreHealth({ ...EMPTY, ...input }).items.find((i) => i.id === id)

test('a new project has 0 of 7, a finished store 7 of 7', () => {
  const none = computeStoreHealth(EMPTY)
  assert.deepEqual([none.doneCount, none.totalCount, none.score, none.readyToSell], [0, 7, 0, false])
  const all = computeStoreHealth(FULL)
  assert.deepEqual([all.doneCount, all.totalCount, all.score, all.readyToSell, all.live.isLive], [7, 7, 100, true, true])
})

test('every step can be ticked on its own, by the thing its text asks for', () => {
  const steps = {
    merchant: { merchant }, legal_pages: { merchant, hasStore: true }, payment: { payments }, shipping: { shipping },
    email_test: { emailTestSentAt: '2026-12-22T10:00:00Z' }, product: { products }, cookie_bar: { hasStore: true },
  }
  for (const [id, input] of Object.entries(steps)) {
    assert.equal(step({}, id).done, false, `${id} starts open`)
    assert.equal(step(input, id).done, true, `${id} gets done`)
  }
})

test('saving the business info ticks it and the counter grows', () => {
  const before = computeStoreHealth({ ...EMPTY, hasStore: true })
  const after = computeStoreHealth({ ...EMPTY, hasStore: true, merchant })
  assert.equal(before.items.find((i) => i.id === 'merchant').done, false)
  assert.equal(after.items.find((i) => i.id === 'merchant').done, true)
  // The legal pages are written from it, so they are ready with it.
  assert.equal(after.items.find((i) => i.id === 'legal_pages').done, true)
  assert.equal(after.doneCount, before.doneCount + 2)
})

test('a half-filled form says what is left', () => {
  const half = { ...merchant, taxId: '123', email: '' }
  assert.deepEqual(missingBusinessInfo(half), ['IČO', 'e-mail'])
  assert.equal(step({ merchant: half }, 'merchant').detail, 'Still missing: IČO and e-mail.')
  assert.equal(step({}, 'merchant').detail, 'Your name, tax number and address.')
  assert.deepEqual(missingBusinessInfo({ ...merchant, country: 'US', taxId: 'EIN-98-7654321' }), [], 'any number outside Czechia')
  assert.equal(missingBusinessInfo(null).length, 6)
})

test('cards always work, so saving the choice is enough', () => {
  const cardOnly = { providers: [], cod: { enabled: false, fee: 0 }, bankTransfer: { enabled: false, qr: true } }
  assert.equal(step({ payments: cardOnly }, 'payment').done, true)
  assert.equal(step({ payments: cardOnly }, 'payment').detail, 'Card.')
  assert.equal(step({ payments: { ...payments, cod: { enabled: true, fee: 30 } } }, 'payment').detail, 'Card, bank transfer and cash on delivery.')
})

test('no delivery, a negative price or a product without a photo is not ready', () => {
  assert.equal(step({ shipping: { ...shipping, methods: [] } }, 'shipping').done, false)
  assert.equal(step({ shipping: { ...shipping, methods: [{ id: 'ppl', label: 'PPL', price: -1 }] } }, 'shipping').done, false)
  assert.equal(step({ products: [{ ...products[0], images: [] }] }, 'product').done, false)
  assert.equal(step({ products: [{ ...products[0], available: false }] }, 'product').done, false)
})

test('a verified domain wins over the store address, an unverified one does not', () => {
  const at = (v) => computeStoreHealth({ ...FULL, deployment: { status: 'ready', domain: 'foo.stores.test', customDomain: 'novacoffee.example', customDomainVerified: v } }).live
  assert.equal(at(true).url, 'novacoffee.example')
  assert.deepEqual([at(false).url, at(false).hasCustomDomain], ['foo.stores.test', false])
})

test('each button opens the place where the step gets done', () => {
  const to = Object.fromEntries(computeStoreHealth({ ...EMPTY, hasStore: true }).items.map((i) => [i.id, i.actionTarget]))
  assert.deepEqual(to, {
    merchant: 'business', legal_pages: 'business', payment: 'payments', shipping: 'shipping', email_test: 'emails', product: 'products', cookie_bar: 'chat',
  })
  // Nothing written yet: the pages and the banner come with the store itself.
  assert.equal(step({ merchant }, 'legal_pages').actionTarget, 'chat')

  const studio = src('app/(app)/project/[id]/StudioClient.tsx')
  const settings = studio.slice(studio.indexOf('const ADMIN_SETTINGS_TABS'))
  for (const tab of ['business', 'payments', 'shipping', 'emails']) {
    assert.match(settings, new RegExp(`id: '${tab}'`), `Settings has ${tab}`)
    assert.match(settings, new RegExp(`settingsTab === '${tab}' &&`), `Settings shows ${tab}`)
  }
  const go = studio.slice(studio.indexOf('function handleHealthAction'), studio.indexOf('function handleHealthAction') + 420)
  assert.match(go, /setSettingsTab\(target\)\s+setAdminTab\('settings'\)/)
  assert.doesNotMatch(go, /publish/)
})

test('the list is read again every time Admin opens on Home, and the orders however Admin opens', () => {
  const studio = src('app/(app)/project/[id]/StudioClient.tsx')
  assert.doesNotMatch(studio, /healthLoaded/)
  assert.match(studio, /\/health`[\s\S]{0,260}\}, \[adminMode, adminTab, projectId\]\)/)
  assert.match(studio, /void handleLoadStoreOrders\(\)[\s\S]{0,260}\}, \[adminMode\]\)/)
})

test('copying always answers on the button', () => {
  const studio = src('app/(app)/project/[id]/StudioClient.tsx')
  assert.equal(studio.match(/clipboard\.writeText/g).length, 1, 'only copyText() copies')
  assert.match(studio, /'Copied' : 'It did not copy'/)
})

test('settings save only what their page shows and never cover saved data with an empty form', () => {
  const panel = src('app/(app)/project/[id]/MerchantPanel.tsx')
  assert.match(panel, /section === 'payments' \? \{ payments_json: payments \} : \{ shipping_json: shipping \}/)
  assert.match(panel, /if \(loadFailed\) return/)
  assert.match(panel, /onClick=\{saveMerchant\} disabled=\{isSaving\}/)
})

test('the test e-mail works for the stores of today and only ever goes to the signed-in person', () => {
  const route = src('app/api/quante/email-test/route.ts')
  assert.match(route, /loadStoreEmailContext\(project\.id\)/)
  assert.doesNotMatch(route, /manifest_versions/)
  assert.match(route, /const to = await resolveVerifiedRecipient\(userId, store\.merchantEmail\)/)
  assert.match(route, /sendEmail\(to, /)
})
