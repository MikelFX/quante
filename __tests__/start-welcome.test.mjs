// /start welcomes before it sells (owner 2026-12-23): the cookie consent is one slim line along the
// bottom edge instead of a corner panel over the third answer, the offer bar is not drawn on /start,
// and a signed-out visitor sees the homepage's coin with what a new account really gets.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = (p) => readFileSync(fileURLToPath(new URL('../' + p, import.meta.url)), 'utf8')
const M = await import('../lib/marketing-pixel.ts')

test('the consent bar has a one-line sentence in every language', () => {
  for (const lang of ['cs', 'en', 'de', 'ru']) {
    const c = M.consentCopy('/start', lang)
    assert.ok(c.line && c.line.length <= 120, lang)
    assert.ok(c.text.length > c.line.length, lang)
    assert.ok(c.accept && c.reject && c.short, lang)
  }
})

test('the consent bar is a slim line along the bottom, not a corner panel', () => {
  const css = src('app/globals.css')
  const rule = css.match(/\n\.q-cc \{([^}]*)\}/)[1]
  assert.match(rule, /left: 12px; right: 12px; bottom: 12px/)
  assert.doesNotMatch(rule, /flex-direction: column/)
  assert.doesNotMatch(rule, /width: min\(350px/)
  const ui = src('components/consent/MarketingConsent.tsx')
  assert.match(ui, /\{t\.line\}/)
  assert.match(ui, /--cc-h/)
  // the answers are unchanged: nothing loads before „Allow marketing“, both choices equal
  assert.match(ui, /stored\?\.marketing && \(/)
  assert.match(ui, /choose\(false\)[^\n]*className="q-cc-btn"/)
  assert.match(ui, /choose\(true\)[^\n]*className="q-cc-btn q-cc-yes"/)
  assert.match(src('app/start/start.css'), /padding-bottom: max\(72px, var\(--cc-h, 0px\)\)/)
})

test('no offer bar on /start', () => {
  const b = src('components/AnnouncementBanner.tsx')
  assert.match(b, /const isStartPath = \(p: string \| null \| undefined\) => p === '\/start' \|\| !!p\?\.startsWith\('\/start\/'\)/)
  assert.match(b, /&& !isStartPath\(pathname\)/)
})

test('signed out, /start shows the free credits from the real grant', () => {
  const c = src('app/start/StartClient.tsx')
  assert.match(c, /\{!signedIn && \(\s*<p className="qo-coin">/)
  assert.match(c, /c\.freeCoin\(CREDIT_COSTS\.welcome_grant\)/)
  assert.match(c, /src="\/home\/coin\.webp"/)
  const copy = src('app/start/copy.ts')
  assert.equal((copy.match(/freeCoin: \(n\) =>/g) || []).length, 4)
  assert.equal((copy.match(/freeCoinWhen: '/g) || []).length, 4)
})
