'use client'

import Image from 'next/image'
import { useRef, useState, type KeyboardEvent } from 'react'
import { PhoneStill } from './Phone'

export interface Sample { id: string; tab: string; name: string; sells: string; look: string; url: string; ink: readonly string[]; /** the store's header color, behind the phone's status bar */ bar: string; dark?: boolean }

/** The sample stores as tabs: what it sells, how it looks, the store on a computer and a phone. */
export function SellerTabs({ samples, words }: { samples: readonly Sample[]; words: { label: string; open: string; alt: string } }) {
  const [on, setOn] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const go = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (on + step + samples.length) % samples.length
    setOn(n)
    list.current?.querySelectorAll<HTMLButtonElement>('button')[n]?.focus()
  }
  return (
    <div className="cm-sell">
      <div className="cm-tabs" role="tablist" aria-label={words.label} ref={list} onKeyDown={go}>
        {samples.map((s, i) => (
          <button key={s.id} type="button" role="tab" id={`tab-${s.id}`} aria-selected={i === on} aria-controls={`pane-${s.id}`} tabIndex={i === on ? 0 : -1} onClick={() => setOn(i)}>{s.tab}</button>
        ))}
      </div>
      {samples.map((s, i) => (
        <div key={s.id} className="cm-pane" role="tabpanel" id={`pane-${s.id}`} aria-labelledby={`tab-${s.id}`} hidden={i !== on}>
          <div className="cm-about">
            <h3>{s.name}</h3>
            <b>{s.sells}</b>
            <p>{s.look}</p>
            <i aria-hidden="true">{s.ink.map((c) => <span key={c} style={{ background: c }} />)}</i>
            <a className="cm-link" href={s.url} target="_blank" rel="noopener">{words.open}</a>
          </div>
          <div className="cm-shop">
            <div className="cm-browser">
              <span aria-hidden="true"><i /><i /><i /></span>
              <Image src={`/home/stores/${s.id}.webp`} alt={words.alt.replace('{name}', s.name)} width={1100} height={718} sizes="(max-width: 900px) 92vw, 720px" />
            </div>
            <span className="cm-mini"><PhoneStill store={s.id} top={s.bar} ink={s.dark ? 'light' : 'dark'} sizes="190px" /></span>
          </div>
        </div>
      ))}
    </div>
  )
}
