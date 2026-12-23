'use client'
import { useHomeT } from '@/content/home-i18n/client'
import Image from 'next/image'
import { useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react'

// A small shop to edit right on /edit: the same moves as the real editor (click a thing, change its
// words, size, color, corners or picture; undo; another size on a phone; publish). Nothing leaves the
// page and nothing is stored.
type Part = 'title' | 'sub' | 'cta' | 'pic' | 'page'
type View = 'computer' | 'phone'
interface Look { title: string; size: Record<View, number>; ink: string; sub: string; cta: string; fill: string; round: number; pic: number; corner: number; bg: string }

const START: Look = { title: 'Made slowly. Used daily.', size: { computer: 54, phone: 38 }, ink: '#2d2621', sub: 'Stoneware in three quiet glazes, thrown by hand.', cta: 'Shop the kiln', fill: '#2d2621', round: 4, pic: 0, corner: 0, bg: '#f5efe6' }
const PICS = [['/samples/hlina-mlha.webp', 'The mug on a table'], ['/samples/prod/bowl-1.webp', 'A glazed bowl'], ['/samples/prod/vase-2.webp', 'A small vase']] as const
const INKS = ['#2d2621', '#b3340a', '#1d6b37', '#2b4ea0', '#a81e5f'] as const
const PAGES = ['#f5efe6', '#fffdf8', '#fbdc7b', '#f9c3d6', '#bfe3c3', '#b3d3f6'] as const
const NAME: Record<Part, string> = { title: 'Headline', sub: 'Text', cta: 'Button', pic: 'Photo', page: 'Background' }

/** White or ink, whichever is easier to read on `hex`. */
const on = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#14110d' : '#fffdf8'
}

export function Playground() {
  const { t, tx } = useHomeT()
  const [first] = useState<Look>(() => tx(START))
  /** Every look so far, newest last. `sliding` = the newest one belongs to a slider drag still going on. */
  const [{ past, sliding }, setHistory] = useState<{ past: readonly Look[]; sliding: boolean }>({ past: [first], sliding: false })
  const [part, setPart] = useState<Part>('title')
  const [view, setView] = useState<View>('computer')
  const [live, setLive] = useState<Look>(first)
  const now = past[past.length - 1]
  const change = (next: Partial<Look>) => setHistory({ past: [...past, { ...now, ...next }], sliding: false })
  /** A slider moves in many small steps; one drag is one step back. */
  const drag = (next: Partial<Look>) => setHistory({ past: [...(sliding ? past.slice(0, -1) : past), { ...now, ...next }], sliding: true })
  const words = (k: 'title' | 'sub' | 'cta') => ({
    contentEditable: true, suppressContentEditableWarning: true, spellCheck: false, role: 'textbox', 'aria-label': t(NAME[k]),
    onFocus: () => setPart(k),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() } },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      const text = (e.currentTarget.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 90)
      if (text && text !== now[k]) change({ [k]: text })
      else e.currentTarget.textContent = now[k]
    },
  })
  const pick = (k: Part) => `el ${k}${part === k ? ' sel' : ''}`
  const saved = live === now
  const n = past.length
  const swatches = (list: readonly string[], value: string, set: (c: string) => void, label: string) => (
    <div className="sw" role="group" aria-label={label}>{list.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={c === value} onClick={() => set(c)} />)}</div>
  )
  return (
    <div className="cm-play">
      <div className="bar">
        <div className="cm-tabs" role="group" aria-label={t('Screen')}>
          {(['computer', 'phone'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{t(v === 'computer' ? 'Computer' : 'Phone')}</button>)}
        </div>
        <span className={saved ? 'state live' : 'state'} aria-live="polite">{t(saved ? 'Live, shoppers see this' : 'Draft, only you see this')}</span>
        <button type="button" className="undo" disabled={n < 2} onClick={() => setHistory({ past: past.slice(0, -1), sliding: false })}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 3 10l5 5M3.5 10H14a6 6 0 0 1 0 12h-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>{t('Undo')}
        </button>
        <button type="button" className="cm-pill go sm" disabled={saved} onClick={() => setLive(now)}><span>{t(saved ? 'Published' : 'Publish')}</span></button>
      </div>
      <div className={`stage ${view}`}>
        <div className="shop" style={{ background: now.bg, color: on(now.bg), '--k': `${now.size[view]}px` } as CSSProperties} onClick={(e) => { if (e.target === e.currentTarget) setPart('page') }}>
          <header onClick={() => setPart('page')}><b>Hlína</b><u>{t('Mugs')}</u><u>{t('Bowls')}</u><u>{t('Cart')}</u></header>
          <div className="copy" key={n} onClick={(e) => { if (e.target === e.currentTarget) setPart('page') }}>
            <p className={pick('title')} style={{ color: now.ink }} {...words('title')}>{now.title}</p>
            <p className={pick('sub')} {...words('sub')}>{now.sub}</p>
            <p className={pick('cta')} style={{ background: now.fill, color: on(now.fill), borderRadius: now.round }} {...words('cta')}>{now.cta}</p>
          </div>
          <button type="button" className={pick('pic')} style={{ borderRadius: now.corner }} aria-label={t('Photo')} onClick={() => setPart('pic')}><Image src={PICS[now.pic][0]} alt={t(PICS[now.pic][1])} width={480} height={480} sizes="480px" /></button>
        </div>
        <aside aria-label={t('What you picked')}>
          <h3>{t(NAME[part])}</h3>
          {part === 'title' && <>
            <label>{t(view === 'phone' ? 'Size on a phone' : 'Size on a computer')}<input type="range" min={24} max={84} value={now.size[view]} onChange={(e) => drag({ size: { ...now.size, [view]: Number(e.target.value) } })} /></label>
            <span>{t('Color')}</span>{swatches(INKS, now.ink, (c) => change({ ink: c }), t('Color of the headline'))}
          </>}
          {part === 'cta' && <>
            <span>{t('Color')}</span>{swatches(INKS, now.fill, (c) => change({ fill: c }), t('Color of the button'))}
            <label>{t('Corners')}<input type="range" min={0} max={30} value={now.round} onChange={(e) => drag({ round: Number(e.target.value) })} /></label>
          </>}
          {part === 'pic' && <>
            <span>{t('Picture')}</span>
            <div className="th" role="group" aria-label={t('Picture')}>{PICS.map(([src, alt], i) => <button key={src} type="button" aria-pressed={now.pic === i} aria-label={t(alt)} onClick={() => change({ pic: i })}><Image src={src} alt="" width={96} height={96} sizes="80px" /></button>)}</div>
            <label>{t('Corners')}<input type="range" min={0} max={160} value={now.corner} onChange={(e) => drag({ corner: Number(e.target.value) })} /></label>
          </>}
          {part === 'page' && <><span>{t('Color')}</span>{swatches(PAGES, now.bg, (c) => change({ bg: c }), t('Color of the page'))}</>}
          {part !== 'pic' && part !== 'page' && <p>{t('Click the words in the shop and type.')}</p>}
          {part === 'page' && <p>{t('Or click the headline, the button or the photo.')}</p>}
        </aside>
      </div>
    </div>
  )
}
