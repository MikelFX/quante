// AssetraDigital design system (packages/ui): the website's base stylesheet stays inside .ad, and
// every --q-* token the app paints with is defined.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../packages/ui/styles/assetra.css', import.meta.url), 'utf8')

test('every rule is scoped under .ad (global CSS is never unloaded on navigation)', () => {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const offenders = []
  // top-level and nested selectors: anything before a "{" that is not an at-rule or keyframe step
  for (const m of noComments.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)) {
    const sels = m[2].split(',').map((s) => s.trim())
    for (const s of sels) {
      if (/^(from|to|\d+(\.\d+)?%)$/.test(s)) continue
      if (s.includes('.ad')) continue
      offenders.push(s)
    }
  }
  assert.deepEqual(offenders, [])
})

test('keyframes are prefixed so they cannot override the app (spin, sheen, blink …)', () => {
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])
  assert.ok(names.length > 20)
  for (const n of names) assert.ok(n.startsWith('ad-'), n)
  for (const m of css.matchAll(/animation(?:-name)?:([^;}]+)/g)) {
    for (const tok of m[1].match(/[a-zA-Z][\w-]*/g) ?? []) {
      if (names.includes('ad-' + tok)) assert.fail(`unprefixed animation name "${tok}" in: ${m[0]}`)
    }
  }
})

test('site.css does not reuse a class name of the design stylesheet by accident', () => {
  // A site-level rule on a design class leaks into every design component using it
  // (a honeypot `.hp` once moved the Harwo product grid `.hp` off screen).
  const site = readFileSync(new URL('../app/(site)/site.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const intentional = new Set(['frm', 'card', 'btn', 'bento', 'pz', 'ftg']) // deliberate extensions, always qualified by a site class (.ftg only as .ftg.ftg-5)
  const designClasses = new Set([...css.matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]))
  const clashes = new Set()
  for (const m of site.matchAll(/\.ad \.([a-z][a-z0-9-]*)/g)) {
    if (designClasses.has(m[1]) && !intentional.has(m[1])) clashes.add(m[1])
  }
  assert.deepEqual([...clashes], [])
})

test('every --q-* token used by the app is defined', async () => {
  const { readdirSync, statSync } = await import('node:fs')
  const { fileURLToPath } = await import('node:url')
  const css = ['packages/ui/styles/app-tokens.css', 'packages/ui/styles/paper-app.css'].map((p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')).join('\n')
  const defined = new Set([...css.matchAll(/(--q-[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
  const used = new Set()
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = dir + '/' + f
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(tsx?|css)$/.test(f)) for (const m of readFileSync(p, 'utf8').matchAll(/var\((--q-[a-z0-9-]+)/g)) used.add(m[1])
    }
  }
  for (const d of ['app', 'components', 'packages']) walk(fileURLToPath(new URL('../' + d, import.meta.url)))
  assert.deepEqual([...used].filter((t) => !defined.has(t)), [])
  assert.ok(used.size > 20)
})
