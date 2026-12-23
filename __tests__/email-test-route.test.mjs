// "Send me a test" (Settings, E-mails): POST /api/quante/email-test for a store of today, whose
// name, colour and currency are in its code and whose contact is in project_secrets. The mail
// goes only to a verified address of the signed-in person, and the checklist's step is recorded.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
const FAKES = new URL('./fakes/', import.meta.url)
const CLERK = `data:text/javascript,${encodeURIComponent(`
  export const auth = async () => ({ userId: globalThis.__user })
  export const currentUser = async () => null
  export const clerkClient = async () => ({ users: { getUser: async () => ({ primaryEmailAddressId: 'e1', emailAddresses: [
    { id: 'e1', emailAddress: 'me@example.com', verification: { status: 'verified' } },
    { id: 'e2', emailAddress: 'shop@example.com', verification: { status: globalThis.__shopVerified ? 'verified' : 'unverified' } },
  ] }) } })`)}`
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/supabase/admin' || specifier === './supabase/admin') return nextResolve(new URL('supabase-admin.mjs', FAKES).href, context)
    if (specifier === '@clerk/nextjs/server') return nextResolve(CLERK, context)
    if (specifier === 'next/server') return nextResolve('next/server.js', context)
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.(ts|mjs|js|json)$/.test(specifier) && !context.parentURL?.includes('node_modules')) return nextResolve(`${specifier}.ts`, context)
    return nextResolve(specifier, context)
  },
})

const { __db } = await import('./fakes/supabase-admin.mjs')
process.env.RESEND_API_KEY = 'test'
const sent = []
globalThis.fetch = async (url, init) => { sent.push({ url: String(url), ...JSON.parse(init.body) }); return new Response('{}') }
const { POST } = await import('../app/api/quante/email-test/route.ts')

const config = (name) => `import type { StoreConfig } from '@/types'\nexport const config: StoreConfig = ${JSON.stringify({
  brand: { name, tagline: '', currency: 'EUR', language: 'en', country: 'DE' }, seo: { title: name, description: '' },
  design: { colors: { bg: '#fff', text: '#111', accent: '#b4552d', accentText: '#fff', muted: '#777', border: '#ddd', surface: '#fff' }, fonts: { heading: 'Inter', body: 'Inter' }, radius: '8px' },
  nav: [], footer: { columns: [], legal: '' },
}, null, 2)}\n`

let n = 0
const project = (files) => {
  const id = `11111111-1111-4111-8111-${String(++n).padStart(12, '0')}`
  __db.tables.projects.push({ id, user_id: `u${n}`, name: 'x' })
  if (files) __db.tables.code_versions.push({ id: `cv${n}`, project_id: id, version_no: 1, files })
  globalThis.__user = `u${n}`
  return id
}
const press = async (projectId) => { const r = await POST(new Request('http://x/', { method: 'POST', body: JSON.stringify({ projectId }) })); return { status: r.status, ...(await r.json()) } }

beforeEach(() => {
  __db.reset()
  __db.tables = { projects: [], code_versions: [], manifest_versions: [], project_secrets: [] }
  sent.length = 0; globalThis.__shopVerified = false
})

test('a store of today gets its test e-mail, even before the business info is filled in', async () => {
  const id = project({ 'data/config.ts': config('Hlína & syn') })
  const r = await press(id)
  assert.deepEqual([r.status, r.ok, r.sentTo], [200, true, 'me@example.com'])
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'me@example.com')
  assert.match(sent[0].subject, /^\[TEST\] /)
  assert.match(sent[0].html, /Hlína &amp; syn/)
  assert.match(sent[0].html, /#b4552d/)
  assert.match(sent[0].html, /€|EUR/)
  assert.ok(__db.tables.project_secrets.find((s) => s.project_id === id)?.email_test_sent_at, 'the step is recorded')
})

test('the store’s own contact is used only when the person has verified it', async () => {
  const id = project({ 'data/config.ts': config('Hlína') })
  __db.tables.project_secrets.push({ project_id: id, merchant_json: { name: 'Hlína', email: 'shop@example.com' } })
  assert.equal((await press(id)).sentTo, 'me@example.com')
  __db.tables.project_secrets[0].email_test_sent_at = null
  globalThis.__shopVerified = true
  assert.equal((await press(id)).sentTo, 'shop@example.com')
})

test('one test a minute, only the owner, and an unbuilt store says what to do', async () => {
  const id = project({ 'data/config.ts': config('Hlína') })
  await press(id)
  assert.equal((await press(id)).status, 429)
  globalThis.__user = 'somebody-else'
  assert.equal((await press(id)).status, 404)
  const empty = await press(project(null))
  assert.equal(empty.status, 422)
  assert.match(empty.error, /Build your store first/)
  assert.equal(sent.length, 1)
})
