// DocThink (/docthink, content/assetra/docthink.ts): our AI contract check on docthink.app, presented on
// the website like Kapsa and El. Sklad. Every screen exists, it is a website page and never a Quante
// module, its name runs in the homepage strip with its own face and hover scene, and no price or
// company number is typed into its copy (the app sells its own credits; there is no company yet).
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
const { docThink, docThinkScreen } = await import(new URL('content/assetra/docthink.ts', ROOT).href)
const { aiProductNames } = await import(new URL('content/assetra/ai.ts', ROOT).href)

test('every screen exists and the showcase uses known screens', () => {
  for (const s of docThink.screens) assert.ok(existsSync(new URL('public' + s.src, ROOT)), s.src)
  for (const id of docThink.showcase.stage) assert.ok(docThinkScreen(id).title, id)
  assert.equal(docThink.appUrl, 'https://docthink.app')
})

test('a website page, not a Quante module', () => {
  assert.match(read('lib/domains.ts'), /'\/docthink'/)
  assert.match(read('app/sitemap.ts'), /'\/docthink'/)
  assert.doesNotMatch(read('content/assetra/modules.ts'), /docthink/i)
})

test('no price, credit count or company number in the copy', () => {
  const copy = JSON.stringify(docThink)
  assert.doesNotMatch(copy, /\d+\s*(Kč|CZK|€|EUR|\$|kredit)/i)
  assert.doesNotMatch(copy, /s\.r\.o|IČO|DIČ/)
})

test('the name runs in the homepage strip with its own face and hover scene', () => {
  const item = aiProductNames.items.find((p) => p.name === 'DocThink')
  assert.ok(item)
  assert.equal(item.href, docThink.path)
  const fonts = aiProductNames.items.map((p) => p.font)
  assert.equal(new Set(fonts).size, fonts.length, 'every name has its own face')
  const css = read('app/(site)/site.css')
  for (const sel of ['.nw-cormorant:hover .nw-scan', '.nw-cormorant:hover .nw-sign', '@keyframes ad-nw-scan']) assert.ok(css.includes(sel), sel)
  assert.match(read('app/(site)/_components/ai/ProductNames.tsx'), /case 'cormorant'/)
})
