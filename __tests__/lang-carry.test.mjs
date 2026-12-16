// The language goes along between assetradigital.agency and quantecode.com (owner 2026-12-16).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// Plain `node --test` (no loader): lib files import each other without the .ts suffix.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const { carryLang } = await import('../lib/lang-carry.ts')
const { LANG_SCRIPT } = await import('../lib/lang-script.ts')

test('a link to our other domain gets the page language', () => {
  assert.equal(carryLang('https://quantecode.com/qads', 'assetradigital.agency', 'de'), 'https://quantecode.com/qads?lang=de')
  assert.equal(carryLang('https://assetradigital.agency/kapsa?x=1#k', 'quantecode.com', 'ru'), 'https://assetradigital.agency/kapsa?x=1&lang=ru#k')
  assert.equal(carryLang('https://www.quantecode.com/', 'assetradigital.agency', 'cs'), 'https://www.quantecode.com/?lang=cs')
})

test('everything else is left alone', () => {
  assert.equal(carryLang('https://quantecode.com/qads', 'quantecode.com', 'de'), null, 'same host')
  assert.equal(carryLang('https://quantecode.com/qads?lang=en', 'assetradigital.agency', 'de'), null, 'already says')
  assert.equal(carryLang('https://example.com/', 'quantecode.com', 'de'), null, 'not ours')
  assert.equal(carryLang('https://quantecode.com/api/x', 'assetradigital.agency', 'de'), null, 'api')
  assert.equal(carryLang('https://quantecode.com/', 'assetradigital.agency', 'fr'), null, 'unknown language')
  assert.equal(carryLang('mailto:info@assetradigital.agency', 'quantecode.com', 'de'), null)
})

test('the tool pages take <html lang> from the choice, Czech by default', () => {
  const run = (path, search = '', cookie = '', host = 'quantecode.com') => {
    const attrs = {}
    const document = { documentElement: { lang: '', setAttribute: (k, v) => { attrs[k] = v } }, cookie }
    new Function('location', 'document', LANG_SCRIPT)({ pathname: path, search, hostname: host }, document)
    return [document.documentElement.lang, 'data-lang-picked' in attrs]
  }
  assert.deepEqual(run('/qads'), ['cs', true])
  assert.deepEqual(run('/qscan', '?lang=de'), ['de', true])
  assert.deepEqual(run('/start', '', 'q_lang=ru'), ['ru', true])
  assert.deepEqual(run('/dashboard'), ['en', false])
})
