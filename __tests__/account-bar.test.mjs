// Who is signed in and with how many credits, on every page with the shared bar (owner 2026-12-23: „ani
// nevím, jestli jsem přihlášený, a nebo tvořím video bez přihlášení“): components/cream/Account.tsx and
// account-store.ts, lib/account-hint.ts, lib/client/session.ts, lib/client/piece-draft.ts, /api/account.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith('@/') ? new URL(`${spec.slice(2)}.ts`, ROOT).href : spec, ctx) })
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

const { ACCOUNT_SCRIPT, signedInAt } = await import('../lib/account-hint.ts')
const { ACCOUNT } = await import('../components/cream/account-words.ts')
const S = await import('../lib/client/session.ts')
const D = await import('../lib/client/piece-draft.ts')

test('before the first paint: the page knows whether somebody is signed in', () => {
  const mark = (cookie) => { const set = []; new Function('document', ACCOUNT_SCRIPT)({ cookie, documentElement: { setAttribute: (...a) => set.push(a.join('=')) } }); return set }
  for (const c of ['', '__client_uat=0', 'a=1; __client_uat=0; __client_uat_Ab-1=0', 'x__client_uat=5', '__client_uat=']) {
    assert.deepEqual(mark(c), [], c)
    assert.equal(signedInAt(c), null, c)
  }
  for (const c of ['__client_uat=1766480000', 'a=1; __client_uat_Ab-1=1766480000; b=2']) {
    assert.deepEqual(mark(c), ['data-account=in'], c)
    assert.equal(signedInAt(c), '1766480000', c)
  }
  const head = read('app/layout.tsx')
  assert.ok(head.indexOf('ACCOUNT_SCRIPT }}') > 0 && head.indexOf('ACCOUNT_SCRIPT }}') < head.indexOf('<body'), 'it runs in <head>')
})

test('one place: the shared bar shows the account, the editor and /start use the same piece', () => {
  const nav = read('components/cream/Nav.tsx')
  assert.equal(nav.match(/<Account /g).length, 1)
  assert.equal(nav.match(/href=\{login\}/g).length, nav.match(/className="cm-login" href=\{login\}/g).length, 'every „Log in“ of the bar goes away with the account')
  for (const f of ['app/creator/editor/Editor.tsx', 'app/start/StartClient.tsx']) assert.match(read(f), /<Account lang=/)
  const css = read('components/cream/account.css').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /html\[data-account\] \.cm-acct \{ display: block/)
  assert.match(css, /html\[data-account\] \.cm :is\(\.cm-login, \.cm-nav-in > \.cm-pill\) \{ display: none/)
  assert.match(css, /html\[data-account\] \.cm-foot li:has\(> a\[href\$="\/login"\]\) \{ display: none/, 'nor does the footer offer „Log in“ to someone signed in')
  assert.match(read('components/cream/Footer.tsx'), /appHref\('\/login'\)/, 'the rule above matches the footer link')
  for (const rule of css.split('}')) {
    const sel = rule.split('{').at(-2)?.trim() ?? ''
    if (sel && !sel.startsWith('@')) for (const s of sel.split(/,(?![^(]*\))/)) assert.match(s.trim(), /^(html\[data-account\] )?\.cm(-|\b)/, s)
  }
  assert.match(css, /text-overflow: ellipsis/, 'a long e-mail stays on its line')
})

test('its words: the four languages of the site, the same things in each', () => {
  assert.deepEqual(Object.keys(ACCOUNT).sort(), ['cs', 'de', 'en', 'ru'])
  for (const [l, w] of Object.entries(ACCOUNT)) {
    assert.deepEqual(Object.keys(w), Object.keys(ACCOUNT.cs), l)
    for (const v of Object.values(w)) assert.ok((typeof v === 'function' ? v(5) : v).length > 2 && !/[—→]/.test(String(v)), l)
  }
  assert.deepEqual([0, 1, 3, 12, 240].map(ACCOUNT.cs.credits), ['0 kreditů', '1 kredit', '3 kredity', '12 kreditů', '240 kreditů'])
})

test('the balance is asked again after a charge and after a refund', () => {
  const store = read('components/cream/account-store.ts')
  assert.match(store, /addEventListener\(CREDITS_CHANGED/)
  assert.match(store, /visibilitychange/)
  const paid = new RegExp(read('app/creator/designs/useAssets.ts').match(/const PAID = \/(.+)\/\n/)[1])
  for (const p of ['jobs', 'jobs/x/iterate', 'jobs/x/final', 'ask', 'shop', 'library/x', 'assets/generate']) assert.match(`/api/creator/${p}`, paid, p)
  assert.match(read('app/creator/JobPanel.tsx'), /if \(refunded\) creditsChanged\(\)/)
  for (const f of ['app/qads/QadsGeneratorClient.tsx', 'app/qgent/QgentSwarmClient.tsx', 'app/qscan/QscanClient.tsx']) assert.match(read(f), /useCreditsStep\(/, f)
})

test('nothing is made without an account: every route of the Creator asks who it is first', () => {
  const PUBLIC = ['designs/shared/[token]', 'library', 'library/[id]', 'quote']
  const routes = readdirSync(new URL('app/api/creator', ROOT), { recursive: true }).filter((f) => f.endsWith('route.ts')).map((f) => f.replace(/\\/g, '/'))
  assert.ok(routes.length > 25)
  let asked = 0
  for (const f of routes) {
    const src = read(`app/api/creator/${f}`)
    for (const [, method, body] of src.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\([^]*?\{\n([^]*?)\n\}/g)) {
      if ((method === 'GET' || f === 'quote/route.ts') && PUBLIC.includes(f.replace('/route.ts', ''))) continue
      const who = body.search(/await auth\(\)|await (owner|signed|mine|guard)\w*\(/i)
      assert.ok(who >= 0 && who < 400, `${method} ${f} does not ask who it is first`)
      asked++
    }
  }
  assert.ok(asked > 30, `${asked} handlers read`)
  assert.match(read('lib/creator/run.ts'), /reserveGeneratorCredits[^]*from\('creator_jobs'\)\.insert/, 'credits are taken before the piece exists')
  assert.match(read('app/api/account/route.ts'), /if \(!userId\) return NextResponse\.json\([^\n]*401/)
  assert.match(read('app/api/account/route.ts'), /private, no-store/)
})

// ── the sign-in that ran out ──
let sent, token
beforeEach(() => {
  sent = []; token = 'fresh'
  const kept = new Map()
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }
  globalThis.window = { Clerk: { loaded: true, session: { getToken: async (o) => { sent.push(`token ${o.skipCache}`); return token } } } }
  globalThis.fetch = async (url) => { sent.push(url); return new Response(null, { status: sent.some((x) => x === 'token true') && token ? 200 : 401 }) }
})

test('a session token lives a minute: a 401 gets a fresh one and the request goes once more', async () => {
  assert.equal((await S.signedFetch('/api/x')).status, 200)
  assert.deepEqual(sent, ['/api/x', 'token true', '/api/x'])
  sent = []; token = null
  assert.equal((await S.signedFetch('/api/x')).status, 401, 'really signed out')
  assert.deepEqual(sent, ['/api/x', 'token true'], 'and nothing is sent twice')
  sent = []; token = 'fresh'
  await Promise.all([S.freshSession(), S.freshSession(), S.freshSession()])
  assert.deepEqual(sent, ['token true'], 'many requests at once ask Clerk once')
  assert.match(read('app/creator/layout.tsx'), /<QuanteClerk>/, 'without Clerk on the page the token would never be renewed')
})

test('the brief waits: kept for a day, the consent never, gone after the order and after signing out', () => {
  const d = { intent: 'Krátký reel', format: 'post', kind: 'image', seconds: 10, slides: 1, language: 'cs', design: '', files: 2 }
  assert.equal(D.keptPiece(), null)
  D.keepPiece(d)
  const { at, ...kept } = D.keptPiece()
  assert.deepEqual(kept, d)
  assert.ok(Date.now() - at < 1000)
  localStorage.setItem('creator:piece:v1', JSON.stringify({ ...d, at: Date.now() - 25 * 3_600_000 }))
  assert.equal(D.keptPiece(), null, 'older than a day')
  localStorage.setItem('creator:piece:v1', '{broken')
  assert.equal(D.keptPiece(), null)
  D.keepPiece(d); D.forgetPiece()
  assert.equal(D.keptPiece(), null)

  const form = read('app/creator/CreatorStudio.tsx')
  assert.doesNotMatch(form.match(/keepPiece\(\{[^}]*\}\)/)[0], /consent/)
  assert.match(form, /forgetPiece\(\)\n\s*open\(r\.data\.jobId\)/)
  assert.match(form, /t\.signInCreate/, 'the button says that an account is needed')
  assert.match(form, /await keepAll\(\)\n\s*window\.location\.assign\(loginHere\(\)\)/, 'and the brief is kept before leaving')
  assert.match(read('components/cream/Account.tsx'), /forgetPiece\(\)\n\s*await clerk\.signOut/)
})
