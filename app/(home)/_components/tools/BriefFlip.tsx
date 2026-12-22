'use client'
import Image from 'next/image'
import { useState } from 'react'

export interface Flip { id: string; tab: string; name: string; url: string; brief: string; img: string; w: number; h: number }

/** Pull the sheet of notepaper aside: under the brief lies the store it became. */
export function BriefFlip({ items }: { items: readonly Flip[] }) {
  const [on, setOn] = useState(0)
  const [p, setP] = useState(52)
  const s = items[on]
  return (
    <div className="cm-flip">
      <div className="cm-tabs" role="group" aria-label="Sample stores">
        {items.map((x, i) => <button key={x.id} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{x.tab}</button>)}
      </div>
      <div className="cm-flip-box" style={{ '--p': `${p}%` } as React.CSSProperties}>
        <div className="store">
          {items.map((x, i) => <Image key={x.id} src={x.img} alt={i === on ? `${x.name}, a sample store made in Studio` : ''} width={x.w} height={x.h} sizes="(max-width: 1080px) 94vw, 1220px" hidden={i !== on} />)}
        </div>
        <div className="note"><p><small>The brief</small>{s.brief}</p></div>
        <i className="grip" aria-hidden="true"><svg viewBox="0 0 44 24"><path d="M14 4 5 12l9 8M30 4l9 8-9 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></i>
        <input type="range" min={0} max={100} value={p} onChange={(e) => setP(Number(e.target.value))} aria-label={`Pull the brief aside to see the ${s.name} store`} aria-valuetext={`${p}% brief, ${100 - p}% store`} />
      </div>
      <p className="cm-flip-foot"><span><b>{s.name}</b> from {s.brief.split(/\s+/).length} words.</span> <a className="cm-link" href={s.url} target="_blank" rel="noopener">Open the store</a></p>
    </div>
  )
}
