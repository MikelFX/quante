// „Nový web místo zastaralého“ (owner 2026-12-18): the homepage card + personal pages /pro/<firma>
// with a before / after slider (content/assetra/pro.ts, app/(site)/_components/pro).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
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
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const P = await import('../content/assetra/pro.ts')
const { pricing } = await import('../content/assetra/site.ts')
const { SITE_PATHS, followsLang } = await import('../lib/domains.ts')
const { leadSource, LEAD_NEEDS } = await import('../lib/assetra/lead.ts')
const { agentPageId } = await import('../lib/agents/page-ids.ts')

test('prices come only from the /web-eshop price list', () => {
  const p = P.renewalPrices('Web')
  assert.equal(p.monthly, pricing.subscription.plans.find((x) => x.name === 'Web').monthly)
  assert.equal(p.upfront, pricing.subscription.upfront)
  assert.equal(p.oneOff, pricing.oneOff.web)
  assert.equal(p.months, pricing.subscription.minMonths)
  assert.equal(P.renewalPrices('E-shop').oneOff, pricing.oneOff.eshop)
  // no price typed into the offer's words
  for (const f of ['content/assetra/pro.ts', 'app/(site)/_components/pro/sections.tsx']) {
    assert.doesNotMatch(read(f), /\b\d{1,3} \d{3}\b|\b990\b|2 490/, `${f}: a price typed in`)
  }
})

test('every personal page has its pictures, a slug for the address and honest sample marking', () => {
  assert.ok(P.proPages.length >= 1)
  const slugs = new Set()
  for (const p of P.proPages) {
    assert.match(p.slug, /^[a-z0-9-]+$/, p.slug)
    assert.ok(!slugs.has(p.slug)); slugs.add(p.slug)
    for (const src of [p.shots.before, p.shots.after]) {
      assert.match(src, new RegExp(`^/pro/${p.slug}/`))
      for (const suf of ['.webp', '-800.webp']) assert.ok(existsSync(new URL('public' + src + suf, ROOT)), src + suf)
    }
    assert.ok(p.shots.beforeAlt.length > 30 && p.shots.afterAlt.length > 30, `${p.slug}: alt texts say what is on the pictures`)
    if (p.sample) assert.equal(p.oldUrl, null, 'a made-up business has no real address')
    else assert.match(p.oldUrl ?? '', /^[a-z0-9.-]+\.[a-z]{2,}/, `${p.slug}: the real address of the old site`)
    assert.ok(p.changes.length >= 2)
    assert.ok(['Web', 'E-shop'].includes(p.plan))
  }
  // a sample page and the homepage card say they are a made-up business
  const view = read('app/(site)/_components/pro/sections.tsx')
  assert.match(view, /page\.sample \? t\(webRenewal\.sampleNote\)/)
  assert.match(view, /w\.sampleNote/)
  assert.match(P.webRenewal.sampleNote, /vymyšlená firma/)
  // no legal form or company id of ours anywhere (no company yet)
  assert.doesNotMatch(read('content/assetra/pro.ts') + view, /s\.r\.o\.|IČO|DIČ/)
})

test('personal pages are website pages in every language, never indexed, in no sitemap or menu', () => {
  assert.ok(SITE_PATHS.includes('/pro/:path*'))
  assert.equal(followsLang('/pro/ukazka', 'site'), true)
  const page = read('app/(site)/(web)/l/[lang]/pro/[slug]/page.tsx')
  assert.match(page, /robots: \{ index: false, follow: false/)
  assert.match(page, /dynamicParams = false/)
  assert.match(page, /generateStaticParams/)
  assert.doesNotMatch(read('app/sitemap.ts'), /\/pro\//)
  assert.doesNotMatch(read('content/assetra/site.ts'), /'\/pro\//)
  assert.equal(agentPageId('/pro/ukazka', 'site'), null)
})

test('the card and the pages fill the contact form (lead source pro), sending nothing themselves', () => {
  assert.equal(leadSource('pro'), 'pro')
  assert.ok(LEAD_NEEDS.includes('Firemní web') && LEAD_NEEDS.includes('E-shop'))
  const view = read('app/(site)/_components/pro/sections.tsx')
  assert.match(view, /via="pro"/)
  assert.match(view, /<Contact num=/)
  assert.doesNotMatch(view, /fetch\(/)
  assert.match(read('app/(site)/_components/ai/sections.tsx'), /<RenewalCard \/>/)
  // the homepage already ends with the contact form the card scrolls to
  assert.match(read('app/(site)/(web)/l/[lang]/custom/page.tsx'), /<Contact num=/)
})

test('the slider is a real range input and moves only a clip-path', () => {
  const s = read('app/(site)/_components/pro/BeforeAfter.tsx')
  assert.match(s, /type="range"/)
  assert.match(s, /aria-label=\{labels\.range\}/)
  const css = read('packages/ui/styles/hrana.css')
  assert.match(css, /\.ad\.hr \.ba-before \{ clip-path: inset\(0 calc\(100% - var\(--ba, 50%\)\) 0 0\); \}/)
  assert.match(css, /\.ad\.hr \.ba-frame:has\(\.ba-range:focus-visible\)/)
})

test('a /pro page carries no letter: no greeting, no signature, no name of ours (owner 2026-12-18)', () => {
  const view = readFileSync(new URL('../app/(site)/_components/pro/sections.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(view, /greeting|pro-sign|Michal Svoboda/)
  const data = readFileSync(new URL('../content/assetra/pro.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(data, /greeting|Dobrý den, pane|Svoboda/)
})
