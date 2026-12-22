// Web & Eshop (/web-eshop), reworked 2026-12-12 (owner: „Udělej ji více propracovanou… detailní… jediné co vymaž
// je sekce Harwo.cz“). CLAUDE.md §13zr.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

test('the Harwo sample is gone from the page, its data and the assistant', () => {
  const page = read('app/(site)/(web)/l/[lang]/web-eshop/page.tsx')
  assert.doesNotMatch(page, /Work/)
  assert.doesNotMatch(read('app/(site)/_components/home/sections.tsx'), /Harwo|harwo|export function Work/)
  for (const f of ['content/assetra/site.ts', 'content/assetra/qgent.ts', 'packages/qgent/public.ts', 'content/qgent-knowledge.json', 'lib/agents/pages.ts']) {
    assert.doesNotMatch(read(f), /Harwo|harwo\.cz/, f)
  }
})

test('every service has a lead, explained features, what you get; the pictures exist in both sizes', () => {
  const site = read('content/assetra/site.ts')
  const block = site.slice(site.indexOf('export const services'), site.indexOf('export const contract'))
  assert.equal((block.match(/\blead: '/g) ?? []).length, 3)
  assert.equal((block.match(/\bget: \[/g) ?? []).length, 3)
  for (const m of block.matchAll(/\{ b: '([^']+)'(, t: '([^']*)')? \}/g)) assert.ok(m[3] && m[3].length > 10, `feature „${m[1]}“ needs an explanation`)
  for (const m of block.matchAll(/src: '(\/web-eshop\/[\w-]+)'/g)) {
    for (const f of [m[1] + '.webp', m[1] + '-800.webp']) assert.ok(existsSync(new URL('../public' + f, import.meta.url)), f)
  }
})

test('the sample shop shows our product photos, not drawn bags', () => {
  const stage = read('app/(site)/_components/home/HeroStage.tsx')
  assert.doesNotMatch(stage, /className="bag"/)
  for (let i = 0; i < 4; i++) {
    assert.match(stage, new RegExp(`/web-eshop/kava-${i}\\.webp`))
    assert.ok(existsSync(new URL(`../public/web-eshop/kava-${i}.webp`, import.meta.url)))
  }
  // the shop's banner is a photo too, and the orders phone is drawn as a device (rim, bezel, island)
  const css = read('packages/ui/styles/paper.css')
  assert.match(css, /\.stagew \.sh-hero \{[^}]*url\(\/web-eshop\/zrno-banner\.webp\)/)
  assert.ok(existsSync(new URL('../public/web-eshop/zrno-banner.webp', import.meta.url)))
  assert.match(css, /\.stagew \.ph-s::before \{/)
})

test('pictures of made-up businesses say so', () => {
  assert.match(read('app/(site)/_components/home/sections.tsx'), /Ilustrační ukázka · vymyšlená firma/)
})
