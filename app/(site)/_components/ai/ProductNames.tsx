import type { CSSProperties, ReactNode } from 'react'
import { InView } from '@ad/ui'
import { aiProductNames } from '@/content/assetra/ai'
import { productNameFontVars } from './product-name-fonts'
import { L } from '@/content/assetra/i18n'

/**
 * The products we have built, as names only, each in its own typeface (owner, 2026-12-04), right
 * under the hero. Since 2026-12-21 (owner: „jedna řada sedmi log … bude působit klidněji a dražší“)
 * it is ONE still row of seven names — no riding band, no looped copies, no lit copy: every product
 * is one link, once, in the HTML and on screen. On phones the row wraps into centred lines.
 * Pointing at a name plays that product's own little scene (owner, 2026-12-04): BRANKA turns Quante
 * green letter by letter, the tail of the Q in Qads runs under the word and back, Kapsa drops tiny
 * gold coins, El. Sklad gets packed into a box (and unpacked on leaving), Quante types lines of code,
 * Qgent's agents (small pixels) fly in and line up under the name, a magnifier glides over DocThink,
 * finds a risky spot and the name is signed underneath. All of it is transform / opacity / clip-path
 * on a few decorative elements; nothing plays on touch screens, with reduced motion or with
 * animations off. Styles `.ad .nw-*` in site.css.
 */

type Font = (typeof aiProductNames.items)[number]['font']
const v = (vars: Record<string, string | number>) => vars as CSSProperties

// Fixed (not random) so server and client render the same.
const COINS = [
  { x: 8, d: 0, r: 1 }, { x: 31, d: 0.42, r: -1 }, { x: 55, d: 0.18, r: 1 }, { x: 78, d: 0.66, r: -1 },
  { x: 20, d: 0.9, r: -1 }, { x: 66, d: 1.12, r: 1 }, { x: 44, d: 1.36, r: -1 }, { x: 90, d: 0.3, r: 1 }, { x: 14, d: 1.55, r: 1 }, { x: 72, d: 0.08, r: -1 },
]
const CODE = [
  { t: 'quante.build(brief)', x: '-6%', y: '-46%' },
  { t: 'npm run dev', x: '52%', y: '-30%' },
  { t: '✓ deploy · 1.2 s', x: '18%', y: '122%' },
]
/** Qgent: where each agent pixel flies in from (em, relative to its place under the name). */
const AGENTS = [
  { x: -1.1, y: -0.9 }, { x: -0.4, y: -1.3 }, { x: 0.5, y: -1.1 }, { x: 1.2, y: -0.6 },
  { x: 1.4, y: 0.7 }, { x: 0.3, y: 1.1 }, { x: -0.6, y: 0.9 }, { x: -1.3, y: 0.4 },
]

function letters(word: string) {
  return word.split('').map((ch, k) => <span key={k} className="nw-ch" style={v({ '--k': k })}>{ch}</span>)
}

function art(font: Font, name: string): ReactNode {
  switch (font) {
    case 'unbounded': // BRANKA
      return letters(name)
    case 'bricolage': { // Qads: the Q is an O with its own tail, so the tail can move
      if (!name.startsWith('Q')) return name
      // The O is drawn by CSS (`::before`) and the real Q is in the text for readers and search
      // engines — the page text used to say „Oads“ (owner 2026-12-16).
      return <><span className="nw-q" data-o="O"><span className="vh">Q</span><i className="nw-tail" /></span>{name.slice(1)}</>
    }
    case 'fraunces': // Kapsa
      return <>{name}<span className="nw-fx" aria-hidden="true">{COINS.map((c, k) => (
        <i key={k} className="nw-coin" style={v({ '--x': c.x + '%', '--d': c.d + 's', '--r': c.r })} />
      ))}</span></>
    case 'shoulders': // El. Sklad
      return <>{name}<span className="nw-box" aria-hidden="true">
        <i className="b-l" /><i className="b-r" /><i className="b-b" /><i className="f-l" /><i className="f-r" /><i className="b-t" />
      </span></>
    case 'cormorant': // DocThink: a magnifier reads the name, marks a risk, then a signature is drawn
      return <>{name}<span className="nw-fx" aria-hidden="true">
        <i className="nw-risk" />
        <i className="nw-scan"><i className="nw-lens" /></i>
        <svg className="nw-sign" viewBox="0 0 120 20" preserveAspectRatio="none">
          <path d="M3 15C9 6 15 2 17 5s-5 12-3 12 6-9 9-9-1 7 2 7 5-5 8-5 1 4 4 4 8-3 14-4 16 0 26-2 18-3 37-4" pathLength="1" />
        </svg>
      </span></>
    case 'mono': // Quante
      return <>{name}<i className="nw-caret" aria-hidden="true" /><span className="nw-fx" aria-hidden="true">{CODE.map((c, k) => (
        <i key={k} className="nw-code" style={v({ '--k': k, '--n': c.t.length, left: c.x, top: c.y })} data-echo={c.t} />
      ))}</span></>
    case 'instrument': // Qgent: the agents fly in and line up under the name
      return <>{name}<span className="nw-fx" aria-hidden="true">{AGENTS.map((a, k) => (
        <i key={k} className="nw-agent" style={v({ '--k': k, '--fx': a.x + 'em', '--fy': a.y + 'em' })} />
      ))}</span></>
  }
}

export function ProductNames() {
  const { label, items } = L(aiProductNames)
  return (
    <InView className={'nw ' + productNameFontVars} aria-label={label}>
      <div className="w nw-top rv">
        <span className="lbl">{label}</span>
        <span className="nw-c" aria-hidden="true">{String(items.length).padStart(2, '0')}</span>
      </div>
      <div className="w nw-band rv">
        <ul className="nw-row">
          {items.map((p) => (
            <li key={p.name}>
              <a href={p.href} className={'nw-a nw-' + p.font} aria-label={`${p.name} – ${p.kind}`}>
                <span className="nw-w">{art(p.font, p.name)}</span>
                <span className="nw-k"><span className="vh"> – </span>{p.kind}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </InView>
  )
}
