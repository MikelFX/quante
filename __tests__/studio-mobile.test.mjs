// Every Studio action is reachable on a phone (owner 2026-12-07: „Na mobile uživatele
// nevidí nějaké tlačítka například jako EDIT“). The desktop top bar's actions (Export,
// Logs, Publish, Q-LIVE, Ads) are in the phone's "More" menu, the mode tabs fit the
// screen instead of hiding past its edge, and the visual editor opens on phones too.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const studio = readFileSync(join(ROOT, 'app/(app)/project/[id]/StudioClient.tsx'), 'utf8')
const editor = readFileSync(join(ROOT, 'app/(app)/project/[id]/VisualEditor.tsx'), 'utf8')

test('Edit visually is not desktop-only', () => {
  assert.ok(!/isDesktop && hasGeneratedOnce && \(\s*<button\s+data-edit-visually/.test(studio))
  assert.match(studio, /\{hasGeneratedOnce && \(\s*<button\s+data-edit-visually/)
  assert.ok(!studio.includes('!wantVisualEdit || !isDesktop'), '?tab=edit opens the editor on phones too')
})

test('the phone layout renders the visual editor', () => {
  const mobile = studio.slice(studio.indexOf('// ── Mobile tabbed layout'))
  assert.match(mobile, /visualEdit \? \(\s*<div[^>]*>\s*<VisualEditor/)
})

test('the phone "More" menu holds every desktop top-bar action', () => {
  const start = studio.indexOf('data-mobile-menu')
  assert.ok(start > 0)
  const menu = studio.slice(start, studio.indexOf('{/* Preview / Logs toggle (desktop only) */}'))
  for (const needle of ['setVisualEdit(true)', 'handlePublish()', 'handleDeploy()', "setActiveTab('logs')", 'handleExport(false)', 'href="/qads"']) {
    assert.ok(menu.includes(needle), `More menu misses ${needle}`)
  }
})

test('mode tabs share the width instead of scrolling out of view', () => {
  const i = studio.indexOf('data-mobile-tabs')
  assert.match(studio.slice(i, i + 2500), /flex: '1 1 0', minWidth: 44/)
})

test('the top bar sits above the tabs so its menus are not covered', () => {
  assert.match(studio, /const TopBar = \([\s\S]{0,300}position: 'relative', zIndex: 20/)
})

test('the visual editor stacks on narrow screens', () => {
  assert.match(editor, /flexDirection: narrow \? 'column' : 'row'/)
  assert.match(editor, /flexWrap: narrow \? 'wrap' : 'nowrap'/)
})
