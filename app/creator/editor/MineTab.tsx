'use client'

// Content Creator editor — "Mine": what the owner made or had drawn for them, and keeping the picked
// things as an element of their own.
import { useState } from 'react'
import type { Look } from '@/lib/creator/kit-edit'
import { fontFamily } from '@/lib/creator/kit-dom'
import { KitFonts } from '../KitPreview'
import { isOpen, type Item } from '../designs/useAssets'
import { Icon } from './controls'
import { Tile, type Shelf } from './Library'

export function MineTab({ items, picked, signedIn, loginUrl, busy, onKeep, onRemove, onFont, onEditFont, ...s }: Shelf & {
  items: Item[]; /** The layers picked on the canvas. */ picked: number; signedIn: boolean; loginUrl: string; busy: boolean
  onKeep: (name: string) => void; onRemove: (id: string) => void; onFont: (id: string) => void; onEditFont: (id: string) => void
}) {
  const { e } = s
  const [name, setName] = useState('')
  const own = items.filter((i): i is Item & { look: Look } => i.slot === 'module' && !!i.look)
  const fonts = items.filter((i) => i.slot === 'font' && i.status === 'ready')
  const drawn = items.filter((i) => ['character', 'frame', 'headline', 'badge', 'button', 'end'].includes(i.slot) && i.status !== 'failed')
  const bin = (i: Item) => <button type="button" className="ce-x" aria-label={`${e.remove}: ${i.name}`} onClick={() => confirm(e.deleteSure) && onRemove(i.id)}><Icon id="bin" /></button>
  if (!signedIn) return <><p className="ce-note">{e.saveMineHint}</p><p className="ce-note">{e.uploadSignIn}</p><a className="cm-pill sm" href={loginUrl}>{e.signIn}</a></>
  return (
    <>
      <form className="ce-form" onSubmit={(ev) => { ev.preventDefault(); if (picked && name.trim()) { onKeep(name.trim()); setName('') } }}>
        <p className="ce-note">{picked ? e.elementName : e.saveMineHint}</p>
        {picked > 0 && <><input className="cr-field" aria-label={e.elementName} placeholder={e.elementPh} maxLength={60} value={name} onChange={(ev) => setName(ev.target.value)} />
          <button className="cm-pill plain sm" disabled={!name.trim() || busy}>{busy ? e.saving : e.saveMine}</button></>}
      </form>
      {!own.length && !fonts.length && !drawn.length && <p className="ce-note">{e.mineEmpty}</p>}
      {own.length > 0 && <section className="ce-shelf"><header><h3>{e.myElements}</h3></header><p className="ce-note">{e.mineLead}</p><div className="ce-grid">
        {own.map((i) => <span key={i.id} className="ce-own"><Tile take={{ look: i.look }} name={i.name} look={i.look} shown assets={s.assets} onTake={s.onTake} onDrag={s.onDrag} />{bin(i)}</span>)}
      </div></section>}
      {drawn.length > 0 && <section className="ce-shelf"><header><h3>{e.myDrawings}</h3></header><div className="ce-grid">
        {drawn.map((i) => <span key={i.id} className="ce-own">{isOpen(i) ? <span className="ce-tile" role="status"><span className="ce-thumb">{e.aiPicture}</span></span> : <Tile take={{ photo: i }} name={i.name} assets={s.assets} onTake={s.onTake} onDrag={s.onDrag}><span className="ce-thumb">{i.url && <img src={i.url} alt="" loading="lazy" draggable={false} />}</span></Tile>}{!isOpen(i) && bin(i)}</span>)}
      </div></section>}
      {fonts.length > 0 && <section className="ce-shelf"><header><h3>{e.myFonts}</h3></header><KitFonts refs={fonts.map((f) => f.id)} assets={s.assets} /><ul className="ce-myfonts">
        {fonts.map((i) => <li key={i.id}><button type="button" style={{ fontFamily: `"${fontFamily(i.id)}"` }} onClick={() => onFont(i.id)}>{i.name}</button>{i.typed && <button type="button" className="cr-link" onClick={() => onEditFont(i.id)}>{e.editFont}</button>}{bin(i)}</li>)}
      </ul></section>}
    </>
  )
}
