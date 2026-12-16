// El. Sklad (/el-sklad, content/assetra/el-sklad.ts): every screen of the phone tour and the homepage
// showcase exists in light and dark, and the customer the app was built for is never named in the
// copy, the page code or the screenshot file names (owner, 2026-12-03: the public name is only „El. Sklad“).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')
const { elSklad, elSkladScreen } = await import(new URL('content/assetra/el-sklad.ts', ROOT).href)

test('every tour screen and the office shot exist in light and dark', () => {
  assert.ok(elSklad.tour.steps.length >= 6)
  for (const s of [...elSklad.tour.steps, elSklad.office.shot]) {
    for (const src of [s.src, s.dark]) assert.ok(existsSync(new URL('public' + src, ROOT)), src)
  }
  for (const id of [...elSklad.showcase.stage, ...elSklad.showcase.screens]) assert.ok(elSkladScreen(id).title, id)
})

test('the original customer is never named', () => {
  const files = [
    'content/assetra/el-sklad.ts',
    'app/(site)/_components/el-sklad/sections.tsx',
    'app/(site)/_components/el-sklad/ElSkladTour.tsx',
    'app/(site)/(web)/l/[lang]/el-sklad/page.tsx',
  ]
  for (const f of files) assert.doesNotMatch(read(f).replace(/^\/\/.*$/gm, ''), /imco/i, f)
  for (const f of readdirSync(new URL('public/el-sklad/', ROOT))) assert.doesNotMatch(f, /imco/i)
  assert.equal(elSklad.name, 'El.\u00a0Sklad') // a no-break space: never „El.“ alone at a line end
})

test('El. Sklad is a website page, not a Quante module', () => {
  assert.match(read('lib/domains.ts'), /'\/el-sklad'/)
  assert.doesNotMatch(read('content/assetra/modules.ts'), /el-sklad|El\.\sSklad/)
})
