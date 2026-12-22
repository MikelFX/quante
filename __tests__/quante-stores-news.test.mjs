// Quante overview, 2026-12-16 (CLAUDE.md §13zv): six stores in one horizontal strip (owner: „vodorovný
// pás s náhledy desktop + mobil by ukázal šíři stylů“) and the three newest changelog entries
// („Novinky jako náhrada za recenze“), read from the database, never typed into the page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/supabase/admin') return { url: 'data:text/javascript,export const supabaseAdmin = {}', shortCircuit: true }
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    return nextResolve(specifier, context)
  },
})
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const N = await import('../lib/quante-news.ts')
const { STORE_SPEED } = await import('../content/assetra/store-speed.ts')

const STORES = {
  axiom: 'https://axiom.stores.quantecode.com',
  seve: 'https://maison-s-ve.stores.quantecode.com',
  mamut: 'https://mamut.stores.quantecode.com',
  koen: 'https://k-en.stores.quantecode.com',
  ardmore: 'https://ardmore-black.stores.quantecode.com',
}

test('stores: HLÍNA + five generated stores, each with a light desktop + phone screenshot', () => {
  const src = read('app/(site)/_components/quante/LiveStores.tsx')
  for (const [id, url] of Object.entries(STORES)) {
    assert.ok(src.includes(url), url)
    for (const kind of ['page', 'phone']) {
      const f = new URL(`public/quante/stores/${id}-${kind}.webp`, ROOT)
      assert.ok(existsSync(f), `${id}-${kind}`)
      assert.ok(statSync(f).size < 60_000, `${id}-${kind} stays light for the phone score`)
    }
    // every language describes the store (cs, en, de, ru)
    assert.equal(src.split(`id: '${id}', name:`).length - 1, 4, `${id} in cs + en + de + ru`)
  }
  for (const n of ['Mamut', 'Kōen', 'Ardmore & Black']) assert.ok(src.includes(n))
  // pictures load lazily; the fine print names every one of our test stores, in both languages
  assert.equal((src.match(/loading="lazy"/g) ?? []).length, 2)
  assert.ok(src.includes('Axiom, Maison Sève, Mamut, Kōen a Ardmore & Black jsou naše testovací obchody'))
  assert.ok(src.includes('Axiom, Maison Sève, Mamut, Kōen and Ardmore & Black are our own test stores'))
  assert.ok(src.includes('Axiom, Maison Sève, Mamut, Kōen und Ardmore & Black sind unsere eigenen Test-Shops'))
  assert.ok(src.includes('Axiom, Maison Sève, Mamut, Kōen и Ardmore & Black — наши собственные тестовые магазины'))
  // the module the owner likes stays: glass card with the studio strip, open + build like it
  assert.match(src, /className="q-ls-card q-ls-show glass"/)
  assert.ok(src.includes("'Otevřít obchod'") && src.includes("'Postavit podobný'"))
})

test('stores: one horizontal strip with arrows, swipe on phones, hover scroll stops at the page end', async () => {
  const css = read('app/(site)/site.css')
  assert.match(css, /\.ad \.q-ls\{display:grid;grid-auto-flow:column;[^}]*overflow-x:auto;[^}]*scroll-snap-type:x mandatory/)
  assert.match(css, /\.ad \.q-ls-card\{scroll-snap-align:start\}/)
  assert.match(css, /translateY\(var\(--ls-end,-70\.9%\)\)/)
  const src = read('app/(site)/_components/quante/LiveStores.tsx')
  assert.match(src, /role="region" aria-label=\{c\.strip\} tabIndex=\{0\}/)
  assert.match(src, /aria-label=\{c\.prev\}/)
  assert.match(src, /aria-label=\{c\.next\}/)
  assert.match(src, /prefers-reduced-motion: reduce/)
  // the share the page slides: 1700 px tall screenshot in a 16:11 box = the old 70.9 %
  const m = src.match(/export const scrollShare = (.*)/)
  assert.ok(m)
  const scrollShare = new Function(`return ${m[1].replace(/: number/g, "")}`)()
  assert.equal(scrollShare(1700), 70.9)
  assert.ok(scrollShare(1401) < 70.9 && scrollShare(1401) > 60)
  assert.equal(scrollShare(400), 0)
  assert.match(read('packages/ui/styles/hrana.css'), /\.q-ls-arrow, \.qj-k em/)
})

test('stores: every running store has a measured phone speed, HLÍNA none', () => {
  for (const [id, url] of Object.entries(STORES)) {
    const m = STORE_SPEED.stores[id]
    assert.ok(m, `${id} measured`)
    assert.equal(m.url, url)
    assert.ok(m.runs >= 5 && m.score > 0 && m.score <= 100)
  }
  assert.ok(!('hlina' in STORE_SPEED.stores))
  for (const id of Object.keys(STORES)) assert.ok(read('scripts/store-speed.mjs').includes(`${id}: '`))
})

test('news: first paragraph, cut at a word; Czech words when the row has them, else English marked', () => {
  const d = 'Qads now makes a complete ad.\n• Upload a photo.\n• Turn on Voice.'
  assert.equal(N.summaryOf(d), 'Qads now makes a complete ad.')
  const long = 'word '.repeat(80).trim()
  const s = N.summaryOf(long)
  assert.ok(s.length <= 191 && s.endsWith('…') && !s.includes('word…'.slice(0, 0) + ' …'))
  const rows = [
    { date: '2026-12-15', title: 'New look', description: 'Glass.\n• x', slug: 'new-look', title_cs: 'Nový vzhled', summary_cs: 'Sklo.' },
    { date: '2026-12-11', title: 'Qgent speed', description: 'Speed on a phone.', slug: 'qgent', title_cs: null, summary_cs: null },
    { date: 'bad', title: 'Broken', description: '' },
    { date: '2026-12-08', title: '', description: 'no title' },
    { date: '2026-12-07', title: 'Five languages', description: 'Five.', slug: null },
    { date: '2026-12-06', title: 'Fourth', description: 'x' },
  ]
  const cs = N.newsItems(rows, 'cs')
  assert.equal(cs.length, N.NEWS_COUNT)
  assert.deepEqual(cs.map((n) => [n.title, n.lang]), [['Nový vzhled', 'cs'], ['Qgent speed', 'en'], ['Five languages', 'en']])
  assert.equal(cs[0].summary, 'Sklo.')
  assert.equal(cs[2].slug, null)
  const en = N.newsItems(rows, 'en')
  assert.deepEqual(en.map((n) => n.title), ['New look', 'Qgent speed', 'Five languages'])
  assert.ok(en.every((n) => n.lang === 'en'))
  assert.equal(en[0].summary, 'Glass.')
})

test('news: read from changelog_entries (published, newest first), never fails the page', async () => {
  const lib = read('lib/quante-news.ts')
  assert.match(lib, /\.from\('changelog_entries'\)/)
  assert.match(lib, /\.eq\('published', true\)/)
  assert.match(lib, /\.order\('date', \{ ascending: false \}\)/)
  assert.match(lib, /\.limit\(NEWS_COUNT\)/)
  assert.match(lib, /abortSignal\(AbortSignal\.timeout/)
  assert.match(lib, /if \(res\.error\) res = await query\('date, title, description, slug'\)/, 'works before the Czech columns exist')
  delete process.env.NEXT_PUBLIC_SUPABASE_URL
  assert.deepEqual(await N.loadQuanteNews('cs'), [])
  const ui = read('app/(site)/_components/quante/QuanteNews.tsx')
  assert.match(ui, /if \(!items\.length\) return null/)
  assert.match(ui, /appHref\('\/changelog'\)/)
  assert.match(ui, /#\$\{encodeURIComponent\(n\.slug\)\}/, 'each item opens its own entry on /changelog')
  assert.match(ui, /lang=\{n\.lang !== locale \? n\.lang : undefined\}/)
  const ov = read('app/(site)/_components/quante/QuanteOverview.tsx')
  assert.match(ov, /<QuanteNews locale=\{locale\} num="05" items=\{news\} \/>/)
  assert.match(read('app/(site)/(quante)/l/[lang]/quante/page.tsx'), /export const revalidate = 600/)
  const admin = read('app/api/admin/changelog/route.ts')
  assert.ok(admin.includes(`revalidatePath('/changelog')`))
  assert.ok(admin.includes(`revalidatePath('/l/[lang]/quante', 'page')`), 'every language of the overview')
  assert.match(read('supabase/migration-changelog-cs.sql'), /add column if not exists title_cs text;[\s\S]*add column if not exists summary_cs text;/)
})

test('news: words follow the house rules', () => {
  const ui = read('app/(site)/_components/quante/QuanteNews.tsx') + read('lib/quante-news.ts')
  assert.doesNotMatch(ui, /ElevenLabs|s\.r\.o\.|IČO/i)
})
