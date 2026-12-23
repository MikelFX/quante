'use client'
import { useHomeT } from '@/content/home-i18n/client'
import Image from 'next/image'
import { useState } from 'react'

export interface Flip { id: string; tab: string; name: string; url: string; brief: string; img: string; w: number; h: number }

/** Pull the sheet of notepaper aside: under the brief lies the store it became. */
export function BriefFlip({ items }: { items: readonly Flip[] }) {
  const { t } = useHomeT()
  const [on, setOn] = useState(0)
  const [p, setP] = useState(52)
  const s = items[on]
  return (
    <div className="cm-flip">
      <div className="cm-tabs" role="group" aria-label={t('Sample stores')}>
        {items.map((x, i) => <button key={x.id} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{x.tab}</button>)}
      </div>
      <div className="cm-flip-box" style={{ '--p': `${p}%` } as React.CSSProperties}>
        <div className="store">
          {items.map((x, i) => <Image key={x.id} src={x.img} alt={i === on ? t('{name}, a sample store made in Studio').replace('{name}', x.name) : ''} width={x.w} height={x.h} sizes="(max-width: 1080px) 94vw, 1220px" hidden={i !== on} />)}
        </div>
        <div className="note"><p><small>{t('The brief')}</small>{s.brief}</p></div>
        <i className="grip" aria-hidden="true"><svg viewBox="0 0 44 24"><path d="M14 4 5 12l9 8M30 4l9 8-9 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></i>
        <input type="range" min={0} max={100} value={p} onChange={(e) => setP(Number(e.target.value))} aria-label={t('Pull the brief aside to see the {name} store').replace('{name}', s.name)} aria-valuetext={t(`${p}% brief, ${100 - p}% store`)} />
      </div>
      <p className="cm-flip-foot"><span><b>{s.name}</b> {t(`from ${s.brief.split(/\s+/).length} words.`)}</span> <a className="cm-link" href={s.url} target="_blank" rel="noopener">{t('Open the store')}</a></p>
    </div>
  )
}
