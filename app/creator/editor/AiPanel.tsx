'use client'

// Content Creator editor — "Make it with AI": a sentence, if wished with a photo, becomes ordinary
// elements in the design; or it changes the picked ones, or everything. What it costs is said before.
import { useState } from 'react'
import { FilePick, Seg } from './controls'
import { creditsIn, type EditorCopy } from './copy-editor'
import { PHOTO_TYPES } from './Library'

export type AiWhat = 'new' | 'change' | 'all'
export interface AiState { busy: 'think' | 'draw' | null; said: string | null; error: string | null; done: boolean }
export const AI_IDLE: AiState = { busy: null, said: null, error: null, done: false }

export function AiPanel({ e, what, setWhat, picked, signedIn, loginUrl, price, state, photo, setPhoto, onAsk, onUndo }: {
  e: EditorCopy; what: AiWhat; setWhat: (w: AiWhat) => void; /** How many elements are picked on the canvas. */ picked: number; signedIn: boolean; loginUrl: string
  price: { ask: number; picture: number } | null; state: AiState; photo: { url: string; file: File } | null; setPhoto: (f: File | null) => void; onAsk: (text: string) => void; onUndo: () => void
}) {
  const [text, setText] = useState('')
  const blocked = what === 'change' && !picked
  return (
    <form className="ce-form ce-ask" onSubmit={(ev) => { ev.preventDefault(); if (text.trim().length > 2 && !blocked) onAsk(text.trim()) }}>
      <p className="ce-note">{e.aiLead}</p>
      <Seg label={e.tabs.ai} value={what} options={(['new', 'change', 'all'] as const).map((w) => [w, e.aiWhat[w]] as const)} onChange={setWhat} />
      {blocked && <p className="ce-note" role="status"><b>{e.aiPick}</b></p>}
      <textarea className="cr-field" rows={4} maxLength={600} aria-label={e.aiLead} placeholder={e.aiPh[what]} value={text} onChange={(ev) => setText(ev.target.value)} />
      <div className="ce-ideas">{e.aiIdeas[what].map((i) => <button key={i} type="button" onClick={() => setText(i)}>{i}</button>)}</div>
      <div className="ce-photo">
        {photo ? <><img src={photo.url} alt="" /><button type="button" className="cr-link" onClick={() => setPhoto(null)}>{e.remove}</button></> : <><FilePick label={e.aiPhoto} accept={PHOTO_TYPES} onFile={setPhoto} /><p className="ce-note">{e.aiPhotoNote} {e.rights}</p></>}
      </div>
      {signedIn ? <button className="cm-pill" disabled={!!state.busy || text.trim().length < 3 || blocked}>{state.busy === 'think' ? e.aiWorking : state.busy === 'draw' ? e.aiPicture : e.aiGo}</button> : <a className="cm-pill" href={loginUrl}>{e.signIn}</a>}
      {price && signedIn && <p className="ce-note">{e.aiPrice.replace('{c}', creditsIn(e, price.ask))} {what === 'new' && e.aiPicPrice.replace('{c}', creditsIn(e, price.picture))}</p>}
      <div role="status">{state.said && <p className="ce-said"><b>{e.aiSaid}</b> {state.said}</p>}{state.done && <p className="ce-note">{e.aiDone} <button type="button" className="cr-link" onClick={onUndo}>{e.aiUndo}</button></p>}</div>
      {state.error && <p className="cr-error" role="alert">{state.error}</p>}
      <p className="ce-note">{e.aiRules}</p>
    </form>
  )
}
