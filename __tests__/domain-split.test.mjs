// The domain split (lib/domains.ts, docs/domain-cutover.md): the AssetraDigital website on
// assetradigital.agency, the app on quantecode.com, one deployment. next.config.ts redirects
// each host's foreign paths, so every route must belong to exactly one side — a new page that is on
// neither list would be served on the wrong host. And Clerk must never reach the website.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
registerHooks({
  resolve: (specifier, context, next) => (specifier.startsWith('@/') ? next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context) : next(specifier, context)),
})
const { SITE_PATHS, APP_PATHS, QUANTE_PATHS, OLD_ADDRESSES, followsLang, hostKind, isSitePath, isClerkFreePage, movedTo, siteHref, appHref } = await import('../lib/domains.ts')
const { agentPageId } = await import('../lib/agents/page-ids.ts')

/** First URL segment a Next path pattern covers ('' for '/'). */
const first = (p) => p.split('/')[1].replace(/:.*$/, '')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

/** Every page / route handler under app/: its URL's first segment and whether the website renders it (app/(site), app/(home)). */
function routes() {
  const app = join(ROOT, 'app')
  return walk(app)
    .filter((f) => /[\\/](page\.tsx|route\.tsx?)$/.test(f))
    .map((f) => {
      const parts = relative(app, f).split(sep).slice(0, -1)
      const url0 = parts.filter((s) => !/^\(.*\)$/.test(s))
      // /l/<lang>/… are the pre-rendered language variants of a public page (lib/site-lang.ts, proxy.ts)
      const url = url0[0] === 'l' && url0[1] === '[lang]' ? url0.slice(2) : url0
      return { file: relative(ROOT, f), seg: url[0] ?? '', site: parts[0] === '(site)' || parts[0] === '(home)' }
    })
    .filter((r) => r.seg !== 'api')
}

test('every route belongs to exactly one host', () => {
  const site = new Set(SITE_PATHS.map(first))
  const app = new Set(APP_PATHS.map(first))
  const quante = new Set(QUANTE_PATHS.map(first))
  for (const s of site) assert.ok(!app.has(s) && !quante.has(s), `/${s} is on two lists`)
  for (const q of quante) assert.ok(!app.has(q), `/${q} is on two lists`)
  for (const r of routes()) {
    if (r.site) assert.ok(site.has(r.seg), `${r.file}: /${r.seg} is a website page — add it to SITE_PATHS`)
    else assert.ok(app.has(r.seg), `${r.file}: /${r.seg} is an app page — add it to APP_PATHS`)
  }
  // the former Quante pages only redirect: nothing renders there any more
  assert.deepEqual(routes().filter((r) => quante.has(r.seg)), [])
})

test('every retired public address leads to a page that exists, in one hop', () => {
  const site = new Set(routes().filter((r) => r.site).map((r) => `/${r.seg}`))
  for (const [from, to] of Object.entries(OLD_ADDRESSES)) {
    assert.ok(!(to.replace(/#.*$/, '') in OLD_ADDRESSES), `${from} → ${to} would redirect again`)
    if (/\.jpg$/.test(to)) assert.ok(existsSync(join(ROOT, 'public', to)), to)
    else if (/\.md$/.test(to)) assert.ok(agentPageId(to, 'site'), `${from} → ${to} has no Markdown`)
    else assert.ok(site.has('/' + to.slice(1).replace(/[/#].*$/, '')), `${from} → ${to}`)
    // exact paths only, never a machine address
    assert.doesNotMatch(from, /[:*]|^\/api\/|^\/\.well-known|^\/qbox/)
  }
  for (const [from, to] of [['/quante', '/'], ['/quante/qads', '/ads'], ['/quante/qgent', '/audit'], ['/quante/qdit', '/edit'], ['/quante/generate', '/studio'], ['/quante/pro-agentury', '/agencies'], ['/en/for-agencies', '/agencies'], ['/en/qads', '/ads'], ['/quante/qads.md', '/ads.md']]) assert.equal(OLD_ADDRESSES[from], to, from)
  const cfg = readFileSync(join(ROOT, 'next.config.ts'), 'utf8')
  assert.match(cfg, /Object\.entries\(OLD_ADDRESSES\)/)
  assert.match(cfg, /\{ source: '\/', destination: SITE_ORIGIN \+ '\/', \.\.\.onApp \}/)
  assert.match(cfg, /hostRedirects\(SITE_PATHS\.filter\(\(p\) => p !== '\/'\), APP_HOST_PATTERN, SITE_ORIGIN, 301\)/)
  // the stores' own addresses and the machine doors are not touched
  assert.doesNotMatch(cfg, /stores\.quantecode/)
})

test('hosts are told apart, previews and localhost serve both', () => {
  assert.equal(hostKind('assetradigital.agency'), 'site')
  assert.equal(hostKind('www.assetradigital.agency'), 'site')
  assert.equal(hostKind('quantecode.com'), 'app')
  assert.equal(hostKind('QuanteCode.com:443'), 'app')
  assert.equal(hostKind('shop.stores.quantecode.com'), 'shared')
  assert.equal(hostKind('quante-git-assetradigital-mikelfxs-projects.vercel.app'), 'shared')
  assert.equal(hostKind('localhost:3000'), 'shared')
  assert.equal(hostKind('assetradigital.agency.evil.com'), 'shared')
})

test('website pages skip Clerk in the proxy, nothing else does', () => {
  for (const p of ['/', '/pricing', '/studio', '/audit', '/custom', '/obchodni-podminky']) assert.ok(isSitePath(p) && isClerkFreePage(p), p)
  for (const p of ['/quantex', '/qads', '/qgent', '/login', '/dashboard', '/api/leads', '/api/qgent/public', '/terms', '/preview/x']) assert.ok(!isClerkFreePage(p), p)
  assert.match(readFileSync(join(ROOT, 'proxy.ts'), 'utf8'), /if \(isClerkFreePage\(req\.nextUrl\.pathname\)\) return NextResponse\.next\(\)/)
})

test('outside production builds the cross-host links stay relative', () => {
  assert.equal(siteHref('/pricing'), '/pricing')
  assert.equal(appHref('/dashboard'), '/dashboard')
})

test('a link written as a former Quante address leads to its new page', async () => {
  assert.equal(movedTo('/quante?lang=en#cenik'), '/pricing')
  assert.equal(movedTo('/quante/qgent/'), '/audit')
  assert.equal(movedTo('/quantex'), null)
  const prev = process.env.NEXT_PUBLIC_VERCEL_ENV
  process.env.NEXT_PUBLIC_VERCEL_ENV = 'production'
  try {
    const d = await import('../lib/domains.ts?prod')
    assert.equal(d.quanteHref('/quante'), 'https://assetradigital.agency/')
    assert.equal(d.quanteHref('/quante#cenik'), 'https://assetradigital.agency/pricing')
    assert.equal(d.quanteHref('/quante/qgent'), 'https://assetradigital.agency/audit')
    assert.equal(d.appHref('/start'), 'https://quantecode.com/start')
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_VERCEL_ENV
    else process.env.NEXT_PUBLIC_VERCEL_ENV = prev
  }
})

test('a file under a page address is not a page in a language', () => {
  assert.equal(followsLang('/custom', 'site'), true)
  assert.equal(followsLang('/custom', 'app'), false)
  assert.equal(followsLang('/pricing', 'site'), false)
  assert.equal(followsLang('/produkty/branka.mp4', 'site'), false)
  assert.equal(followsLang('/el-sklad/pripadova-studie', 'shared'), true)
})

// Clerk only in the app: these layouts wrap their tree in <QuanteClerk>.
const CLERK_ROOTS = ['app/(app)', 'app/(marketing)', 'app/login', 'app/signup', 'app/qads', 'app/qscan', 'app/qgent', 'app/qbox', 'app/agent-shops', 'app/founders', 'app/plnolet/ucet']

const norm = (f) => relative(ROOT, f).split(sep).join('/')
const clientClerk = (src) => /from ['"]@clerk\/nextjs['"]/.test(src)

test('the root layout and the website do not load Clerk', () => {
  const root = readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8')
  assert.ok(!/@clerk/.test(root), 'app/layout.tsx imports Clerk')
  for (const f of [...walk(join(ROOT, 'app', '(site)')), ...walk(join(ROOT, 'app', '(home)')), ...walk(join(ROOT, 'components', 'cream'))]) {
    assert.ok(!/@clerk|QuanteClerk/.test(readFileSync(f, 'utf8')), `${norm(f)} uses Clerk`)
  }
})

test('every client use of Clerk sits under a layout that provides it', () => {
  for (const r of CLERK_ROOTS) {
    const layout = readFileSync(join(ROOT, r, 'layout.tsx'), 'utf8')
    assert.ok(/<QuanteClerk>/.test(layout), `${r}/layout.tsx does not wrap its tree in <QuanteClerk>`)
  }
  const inRoot = (f) => CLERK_ROOTS.some((r) => f.startsWith(r + '/'))
  const files = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'components'))].filter((f) => /\.tsx?$/.test(f)).map((f) => [norm(f), readFileSync(f, 'utf8')])
  for (const [f, src] of files) {
    if (f.startsWith('app/api/') || f === 'components/auth/QuanteClerk.tsx') continue
    if (clientClerk(src)) assert.ok(inRoot(f), `${f} uses @clerk/nextjs outside the Clerk layouts`)
  }
})
