// Publishing answers on the Publish page (2026-12-22). Before, that page had no button for
// changes that wait, and what Publish or Go live said went only into the chat: pressed in
// Admin or in the phone's menu, nothing visible happened.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const studio = readFileSync(join(ROOT, 'app/(app)/project/[id]/StudioClient.tsx'), 'utf8')
const between = (from, to) => {
  const a = studio.indexOf(from)
  assert.ok(a > 0, from)
  const b = studio.indexOf(to, a + from.length)
  assert.ok(b > a, to)
  return studio.slice(a, b)
}

test('the Publish page has the button for changes that wait, and shows the result', () => {
  const card = between('const PublishPanel = (', '{/* ── Is it live? ── */}')
  assert.match(card, /\{\(pendingChanges \|\| noteNow\) && \(/)
  assert.match(card, /\{pendingChanges && \(\s*<button onClick=\{handlePublish\}/)
  assert.match(card, /role="status"[^>]*>\{noteNow\.text\}/)
})

test('Publish in the phone menu opens the page with its result', () => {
  const menu = between('data-mobile-menu', '{liveHref ? (')
  assert.match(menu, /setAdminMode\(false\); setActiveTab\('publish'\); void handlePublish\(\)/)
})

test('every answer of Publish and Go live is noted there, and a refusal opens the page', () => {
  const publish = between('async function handlePublish()', 'function handleEditorExit(')
  assert.equal((publish.match(/setMessages\(/g) ?? []).length, 1, 'only through say()')
  assert.match(publish, /noteLive\(content, type === 'error'\)/)
  const deploy = between('async function handleDeploy()', 'async function handleStoreUpdate()')
  assert.equal((deploy.match(/noteLive\([^\n]*, true\)/g) ?? []).length, 2)
  assert.match(studio, /if \(open\) \{ setAdminMode\(false\); setActiveTab\('publish'\); setDesktopTab\('publish'\) \}/)
})
