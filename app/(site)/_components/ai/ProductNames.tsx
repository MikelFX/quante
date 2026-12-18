import type { CSSProperties, ReactNode } from 'react'
import { InView } from '@ad/ui'
import { aiProductNames } from '@/content/assetra/ai'
import { productNameFontVars } from './product-name-fonts'
import { BandSync } from './BandSync'
import { L } from '@/content/assetra/i18n'

/**
 * The products we have built, as names only, each in its own typeface (owner, 2026-12-04), right
 * under the hero: a glass band through which the names slowly ride in from the side, lighting up
 * as they pass the middle (a second, masked "lit" copy of the track). The two tracks run their own
 * CSS animations, and Safari on phones lets them drift apart when the band is paused off screen —
 * every name was drawn twice, offset (2026-12-11) — so `BandSync` keeps the lit copy on the base
 * track's clock. Pointing at a name stops the band and plays that product's own little
 * scene (owner, 2026-12-04): BRANKA turns Quante green letter by letter, the tail of the Q in Qads
 * runs under the word and back, Kapsa drops tiny gold coins, El. Sklad gets packed into a box (and
 * unpacked on leaving), QuanteCode types lines of code, Qails sends little e-mails, a magnifier
 * glides over DocThink, finds a risky spot (a warm highlight) and the name is signed underneath. All of it is
 * transform / opacity / clip-path on a few decorative elements; nothing plays on touch screens, with
 * reduced motion or with animations off. The first run of names is the real list (links, read by
 * screen readers); the copies that make the loop seamless are hidden from assistive tech and the tab
 * order. Styles `.ad .nw-*` in site.css.
 */
const RUNS = 4 // the track moves by -50 %, so half of it must be wider than any screen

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
const MAILS = [0, 1, 2, 3]

/** A word as page text, or — in the copies that only make the loop seamless — drawn by CSS
 *  (`[data-echo]`), so the page text names every product once, not eight times (2026-12-18). */
function txt(word: string, echo: boolean): ReactNode {
  return echo ? <span data-echo={word} /> : word
}

function letters(word: string, echo: boolean) {
  return word.split('').map((ch, k) => (
    echo
      ? <span key={k} className="nw-ch" style={v({ '--k': k })} data-echo={ch} />
      : <span key={k} className="nw-ch" style={v({ '--k': k })}>{ch}</span>
  ))
}

function art(font: Font, name: string, echo: boolean): ReactNode {
  switch (font) {
    case 'unbounded': // BRANKA
      return letters(name, echo)
    case 'bricolage': { // Qads: the Q is an O with its own tail, so the tail can move
      if (!name.startsWith('Q')) return txt(name, echo)
      // The O is drawn by CSS (`::before`) and the real Q is in the text for readers and search
      // engines — the page text used to say „Oads“ (owner 2026-12-16).
      return <><span className="nw-q" data-o="O">{echo ? null : <span className="vh">Q</span>}<i className="nw-tail" /></span>{txt(name.slice(1), echo)}</>
    }
    case 'fraunces': // Kapsa
      return <>{txt(name, echo)}<span className="nw-fx" aria-hidden="true">{COINS.map((c, k) => (
        <i key={k} className="nw-coin" style={v({ '--x': c.x + '%', '--d': c.d + 's', '--r': c.r })} />
      ))}</span></>
    case 'shoulders': // El. Sklad
      return <>{txt(name, echo)}<span className="nw-box" aria-hidden="true">
        <i className="b-l" /><i className="b-r" /><i className="b-b" /><i className="f-l" /><i className="f-r" /><i className="b-t" />
      </span></>
    case 'cormorant': // DocThink: a magnifier reads the name, marks a risk, then a signature is drawn
      return <>{txt(name, echo)}<span className="nw-fx" aria-hidden="true">
        <i className="nw-risk" />
        <i className="nw-scan"><i className="nw-lens" /></i>
        <svg className="nw-sign" viewBox="0 0 120 20" preserveAspectRatio="none">
          <path d="M3 15C9 6 15 2 17 5s-5 12-3 12 6-9 9-9-1 7 2 7 5-5 8-5 1 4 4 4 8-3 14-4 16 0 26-2 18-3 37-4" pathLength="1" />
        </svg>
      </span></>
    case 'mono': // QuanteCode
      return <>{txt(name, echo)}<i className="nw-caret" aria-hidden="true" /><span className="nw-fx" aria-hidden="true">{CODE.map((c, k) => (
        <i key={k} className="nw-code" style={v({ '--k': k, '--n': c.t.length, left: c.x, top: c.y })} data-echo={c.t} />
      ))}</span></>
    case 'instrument': // Qails
      return <>{txt(name, echo)}<span className="nw-fx" aria-hidden="true">{MAILS.map((k) => (
        <i key={k} className="nw-mail" style={v({ '--k': k })} />
      ))}</span></>
  }
}

export function ProductNames() {
  const { label, items } = L(aiProductNames)
  const track = (lit: boolean) => (
    <ul className="nw-track">
      {Array.from({ length: RUNS }, (_, run) =>
        items.map((p) => {
          const real = !lit && run === 0
          const external = /^https?:\/\//.test(p.href)
          return (
            <li key={`${run}-${p.name}`} className={real ? undefined : 'nw-dup'} aria-hidden={real ? undefined : true}>
              <a
                href={p.href}
                className={'nw-a nw-' + p.font}
                aria-label={real ? `${p.name} – ${p.kind}` : undefined}
                tabIndex={real ? undefined : -1}
                {...(external ? { target: '_blank', rel: 'noopener' } : {})}
              >
                <span className="nw-w">{art(p.font, p.name, !real)}</span>
              </a>
            </li>
          )
        }),
      )}
    </ul>
  )
  return (
    <InView className={'nw ' + productNameFontVars} aria-label={label}>
      <div className="w nw-top rv">
        <span className="lbl">{label}</span>
        <span className="nw-c" aria-hidden="true">{String(items.length).padStart(2, '0')}</span>
      </div>
      <div className="nw-band rv">
        <div className="nw-lane">{track(false)}</div>
        <div className="nw-lane nw-lit" aria-hidden="true">{track(true)}</div>
        <BandSync />
      </div>
    </InView>
  )
}
