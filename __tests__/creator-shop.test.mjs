// Content Creator → Studio: a Brand kit on a shop and a picture on its home page (pure part).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blend, fontStack, homeFile, pictureSection, placeOnHome, restyleRequest, shopColors, withShopFonts } from '../lib/creator/shop-look.ts'
import { contrast } from '../lib/creator/kit.ts'
import { FONT_LIBRARY } from '../lib/creator/font-metrics.ts'
import { THEME_FONT_RE, THEME_COLOR_RE, THEME_COLOR_KEYS, sanitizeTheme } from '../lib/store-theme-shared.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('any palette becomes a readable shop', () => {
  const palettes = [
    ['#1d1b18', '#ff5e24', '#faf6ee'], ['#ffffff', '#ffd23f', '#111111'], ['#2c3e50'], [], ['#777777', '#888888', '#999999'],
    ['#ff0000', '#00ff00', '#0000ff'], ['#0d0c0b', '#0d0c0b', '#0d0c0b'], ['#eeeeee', '#ffffff', '#fafafa', '#ff2d8a'], ['#5d7a4a', '#c8a27a', '#f4efe6', '#1f2a1a'],
  ]
  let seed = 7
  const rnd = () => `#${[0, 1, 2].map(() => ((seed = (seed * 1103515245 + 12345) % 2147483648) % 256).toString(16).padStart(2, '0')).join('')}`
  for (let i = 0; i < 400; i++) palettes.push(Array.from({ length: 2 + (i % 5) }, rnd))
  for (const p of palettes) {
    const c = shopColors(p)
    assert.deepEqual(Object.keys(c).sort(), [...THEME_COLOR_KEYS].sort())
    for (const v of Object.values(c)) assert.match(v, THEME_COLOR_RE)
    assert.ok(contrast(c.text, c.bg) >= 4.5, `text ${p}`)
    assert.ok(contrast(c.muted, c.bg) >= 4.5, `muted ${p}`)
    assert.ok(contrast(c.accentText, c.accent) >= 4.5, `button ${p} ${JSON.stringify(c)}`)
    assert.ok(sanitizeTheme({ colors: c, fonts: { heading: 'Inter, sans-serif', body: 'Inter, sans-serif' }, radius: '8px' }))
  }
  // A sensible palette is taken as it is.
  const c = shopColors(['#1d1b18', '#ff5e24', '#faf6ee'])
  assert.deepEqual([c.text, c.accent, c.bg], ['#1d1b18', '#ff5e24', '#faf6ee'])
  assert.equal(blend('#000000', '#ffffff', 0.5), '#808080')
})

test('every font of the editor can be loaded by a shop', () => {
  for (const f of FONT_LIBRARY) {
    const s = fontStack({ name: f.name })
    assert.ok(s, f.name)
    assert.match(s, THEME_FONT_RE)
  }
  const own = { id: '1a2b3c4d-0000-4000-8000-000000000000', url: 'https://x.supabase.co/storage/v1/object/public/store-fonts/u/p/1a.ttf', otf: false }
  assert.match(fontStack(own), THEME_FONT_RE)
  assert.equal(fontStack({ name: 'Comic Nothing' }), null)

  const css = '@import "tailwindcss";\n\n:root { --radius: 8px; }\n'
  const a = withShopFonts(css, [own, { name: 'Oswald' }])
  assert.match(a, /^@import url\("https:\/\/fonts\.googleapis\.com\/css2\?family=Oswald:wght@400\.\.700&display=swap"\); \/\* brand kit \*\/\n@import "tailwindcss";/)
  assert.match(a, /@font-face \{ font-family: 'brand-1a2b3c4d'; src: url\("https:\/\/x\.supabase\.co[^"]+"\) format\("truetype"\)/)
  // Another kit replaces the fonts of the one before, the rest of the file stays.
  const b = withShopFonts(a, [{ name: 'Caveat' }, { name: 'Caveat' }])
  assert.ok(!b.includes('Oswald') && !b.includes('@font-face') && b.includes('family=Caveat:wght@400..700&display') && b.includes(':root { --radius: 8px; }'))
  assert.equal(withShopFonts(b, [{ name: 'Inter' }]).trim(), css.trim())
  assert.equal(withShopFonts(a, [own, { name: 'Oswald' }]), a)
})

test('a picture goes on the home page, whatever way the page is written', () => {
  const s = pictureSection({ url: 'https://x.supabase.co/a.webp', name: 'Jarní "sleva" {x} <b>', w: 800, h: 600, small: true })
  assert.ok(!/alt="[^"]*[{}<>][^"]*"/.test(s))
  const pages = {
    list: `import Hero from '@/components/store/Hero'\nexport default function Home() {\n  return (\n    <main>\n      <Hero />\n      <Grid items={[1]} />\n      <Faq />\n    </main>\n  )\n}\n`,
    deep: `export default function Home() {\n  const x = 1\n  if (!x) return <p>nothing</p>\n  return <main><div className="w">{/* top */}<section>a</section><section>b</section></div></main>\n}\n`,
    fragment: `const Page = () => (\n  <>\n    <Hero />\n    {list.map((p) => <Card key={p} />)}\n  </>\n)\nexport default Page\n`,
    one: `import HomeClient from './HomeClient'\nexport default function Page() {\n  return <HomeClient />\n}\n`,
    async: `export default async function Page() {\n  return (\n    <div>\n      <Hero />\n      <Rest />\n    </div>\n  )\n}\n`,
  }
  for (const [name, src] of Object.entries(pages)) for (const where of ['top', 'bottom']) {
    const out = placeOnHome(src, s, where)
    assert.ok(out, name)
    assert.equal(out.replace(s, '').replace(/\s|<>|<\/>/g, ''), src.replace(/\s|<>|<\/>/g, ''), `${name}: nothing else changes`)
  }
  assert.ok(placeOnHome(pages.list, s, 'top').indexOf(s) < pages.list.indexOf('<Grid') + 1)
  assert.match(placeOnHome(pages.list, s, 'top'), /<Hero \/>\n {6}<section/)
  assert.match(placeOnHome(pages.list, s, 'bottom'), /<Faq \/>\n {6}<section/)
  assert.match(placeOnHome(pages.deep, s, 'top'), /<section>a<\/section>\n[\s\S]*creat|<section>a<\/section>\s*<section className/)
  assert.match(placeOnHome(pages.one, s, 'top'), /<>\s*<HomeClient \/>\s*<section[\s\S]*<\/>/)
  for (const bad of ['', 'export const x = 1', 'export default function P() { return null }', 'export default function P() { return cond ? <A /> : <B /> }']) assert.equal(placeOnHome(bad, s, 'top'), null)
})

test('the home page is followed to the file its parts are in', () => {
  const page = `import HomePage from '@/components/store/HomePage'\nexport default function Page() {\n  return <HomePage />\n}\n`
  const body = `export default function HomePage() {\n  return <main><Hero /><Grid /></main>\n}\n`
  assert.equal(homeFile({ 'app/page.tsx': page, 'components/store/HomePage.tsx': body }), 'components/store/HomePage.tsx')
  assert.equal(homeFile({ 'app/page.tsx': page.replace("HomePage from '@/components/store/HomePage'", "{ HomePage } from '../components/store/HomePage'").replace('return <HomePage />', 'return <main><HomePage /></main>'), 'components/store/HomePage.tsx': body }), 'components/store/HomePage.tsx')
  assert.equal(homeFile({ 'app/page.tsx': page }), 'app/page.tsx')
  assert.equal(homeFile({ 'app/page.tsx': body }), 'app/page.tsx')
  assert.equal(homeFile({}), 'app/page.tsx')
})

test('everything lands as a draft, and only the look may change', () => {
  const shop = read('lib/creator/shop.ts')
  assert.match(shop, /saveVersion\(/)
  assert.match(shop, /autoDeployCodeVersion\(/)
  assert.ok(!/createLiveDeployment|promote/.test(shop))
  assert.match(shop, /sensitiveReasons\(/)
  assert.match(shop, /filterAiStoreFiles\(/)
  assert.match(shop, /refundDebit\(/)
  const route = read('app/api/creator/shop/route.ts')
  assert.match(route, /getOwnedProject/)
  assert.match(read('next.config.ts'), /'\/api\/creator\/shop': \[/)
  assert.match(read('supabase/migration-creator-designs.sql'), /'store-fonts', 'store-fonts', true/)
  const ask = restyleRequest({ name: 'Moje {značka}', colors: shopColors([]), fonts: ['Inter', 'Inter'], style: 'Klid a dřevo', lang: 'cs', shot: true })
  assert.match(ask, /Keep every word, product, price, link/)
  assert.match(ask, /Klid a dřevo/)
  assert.ok(!/[Qq]uante/.test(ask))
})
