// The homepage hero on a computer (owner 2026-12-23): the headline is never covered by the phone, the
// coin or the cards, and the free website check is the second first step right under the buttons,
// its answer opening under the hero and ending with the offer of a new website.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const css = src('app/(home)/home.css')
const hero = src('app/(home)/_components/Hero.tsx')
const check = src('app/(home)/_components/SiteCheck.tsx')
const page = src('app/(home)/l/[lang]/page.tsx')

// the desktop rules: everything before the first @media
const desk = css.slice(0, css.indexOf('@media'))
const num = (re) => Number(desk.match(re)[1])

test('hero: the objects keep clear of the headline on the desktop sheet', () => {
  const sayLeft = num(/\.cm-say \{[^}]*left: calc\(([\d.]+) \* var\(--u\)\)/)
  const sayTop = num(/\.cm-say \{[^}]*top: calc\(([\d.]+) \* var\(--u\)\)/)
  const size = num(/\.cm-say h1 \{ --hs: 1; font-size: calc\(([\d.]+) \* var\(--u\) \* var\(--hs\)\)/)
  const obj = (n) => ({ x: num(new RegExp(`\\.cm-obj\\.${n} \\{ --x: ([\\d.-]+)`)), y: num(new RegExp(`\\.cm-obj\\.${n} \\{[^}]*--y: ([\\d.-]+)`)), w: num(new RegExp(`\\.cm-obj\\.${n} \\{[^}]*--w: ([\\d.]+)`)) })
  const phone = obj('phone'), ads = obj('ads'), coin = obj('coin')
  // the two lines, measured in the browser at 7 units: ~54 units wide, the second set 1.5 further in
  const lineW = 54.3 * (size / 7)
  const bottom = sayTop + size * 1.04 * 2
  assert.ok(phone.x + phone.w * 0.96 - 4 < sayLeft, 'the phone tilts away before the first word')
  assert.ok(ads.y + ads.w * (580 / 760) < sayTop + 1, 'the ads card ends above the first line')
  assert.ok(coin.x > sayLeft + 1.5 + lineW + 1.5, 'the coin stands clear of the full stop after “tools.”')
  assert.ok(coin.y < bottom, 'and still beside the words, not pushed into a corner')
  // the longer Czech, German and Russian lines are set smaller (measured at 1280 px: the second line of each
  // ends at most where the English one does)
  for (const l of ['cs', 'de', 'ru']) assert.ok(num(new RegExp(`\\.cm-say h1:lang\\(${l}\\) \\{ --hs: ([\\d.]+)`)) < 1, l)
})

test('the free check sits in the hero and answers right under it', () => {
  assert.match(hero, /<HeroCheck \/>/)
  assert.match(check, /export function HeroCheck\(/)
  assert.match(check, /action="\/#audit" method="get"/, 'works without JavaScript: /?web=…#audit')
  assert.match(check, /name="web"/)
  assert.match(page, /<Hero \/>\s*\{\/\*[^*]*\*\/\}\s*<div className="cm-checked"><SiteCheck field=\{false\} \/><\/div>/)
  assert.doesNotMatch(src('app/(home)/_components/Audit.tsx'), /SiteCheck/, 'not a second time further down')
  assert.match(src('app/(home)/l/[lang]/audit/page.tsx'), /<SiteCheck \/>/, 'the Audit page keeps its own field')
  assert.match(check, /get\('web'\)/, 'the offer link still runs the check by itself')
})

test('the answer ends with the offer of a new website', () => {
  assert.match(check, /data-talk="site" data-via="audit"/)
  assert.match(check, /Get a new website/)
  assert.match(check, /href=\{href\(LINKS\.renewal\)\}/)
  assert.equal(src('content/home-links.ts').match(/renewal: '([^']+)'/)[1], '/custom?lang=en#novy-web')
})

test('phones: the first screen is as it was, the check comes at the foot of the sheet', () => {
  const phoneCss = css.slice(css.indexOf('@media (max-width: 680px)'))
  assert.match(phoneCss, /\.cm-hcheck \{ position: absolute;[^}]*top: calc\(152 \* var\(--u\)\)/)
  for (const [n, v] of [['phone', '--x: 9; --y: 88; --w: 41;'], ['ads', '--x: 48.6; --y: 82.6; --w: 27;'], ['coin', '--x: 51; --y: 107; --w: 21;'], ['audit', '--x: 42; --y: 131; --w: 26;']]) {
    assert.ok(phoneCss.includes(`.cm-obj.${n} { ${v} }`), n)
  }
})
