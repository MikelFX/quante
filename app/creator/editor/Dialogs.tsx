'use client'

// Content Creator editor — getting the work out: a file (free, no AI), or one step into the owner's
// shop. In the shop everything lands as a draft; only the owner publishes it, in Studio.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { appHref } from '@/lib/domains'
import type { DesignKit } from '@/lib/creator/kit'
import { errorText, type DesignCopy } from '../copy-design'
import { api } from '../designs/useAssets'
import { Icon, Seg } from './controls'
import { creditsIn, type EditorCopy } from './copy-editor'

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  return (
    <dialog ref={box} className="ce-dialog" aria-label={title} onCancel={(ev) => { ev.preventDefault(); onClose() }} onClick={(ev) => { if (ev.target === box.current) onClose() }}>
      <div><header><h2>{title}</h2><button type="button" className="ce-x" onClick={onClose}><Icon id="close" /></button></header>{children}</div>
    </dialog>
  )
}
function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: { id: T; words: readonly string[]; off?: boolean; more?: string }[]; onChange: (v: T) => void }) {
  return <div className="ce-choice" role="radiogroup" aria-label={name}>{options.map((o) => <label key={o.id} data-off={o.off || undefined}><input type="radio" name={name} checked={value === o.id} disabled={o.off} onChange={() => onChange(o.id)} /><span><b>{o.words[0]}</b><small>{o.words[1]}{o.more && ` ${o.more}`}</small></span></label>)}</div>
}

interface Common { e: EditorCopy; d: DesignCopy; lang: 'cs' | 'en'; kit: DesignKit; view: 'reel' | 'post'; /** The second the picture stands at. */ at: number; sel: string[]; name: string; /** The style in the owner's own words. */ style: string; signedIn: boolean; loginUrl: string; onClose: () => void }
type FileKind = 'jpg' | 'png' | 'pick' | 'mp4'

export function ExportDialog({ e, d, lang, kit, view, at, sel, name, signedIn, loginUrl, onClose }: Common) {
  const [kind, setKind] = useState<FileKind>(sel.length ? 'pick' : view === 'reel' ? 'mp4' : 'jpg')
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({})
  async function go() {
    setState({ busy: true })
    try {
      const res = await fetch('/api/creator/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kit, view, at, lang, kind, ids: kind === 'pick' ? sel : [] }) })
      if (!res.ok) { const x = await res.json().catch(() => ({})); setState({ error: errorText(d, res.status === 429 ? 'rate_limited' : x.code) }); return }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = `${name.trim().replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'design'}.${kind === 'pick' ? 'png' : kind}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setState({})
    } catch {
      setState({ error: errorText(d) })
    }
  }
  return (
    <Dialog title={e.xTitle} onClose={onClose}>
      <p className="ce-note">{e.xLead}</p>
      <Choice name={e.xTitle} value={kind} onChange={setKind} options={(['jpg', 'png', 'pick', 'mp4'] as const).map((id) => ({ id, words: e.xKinds[id], off: (id === 'pick' && !sel.length) || (id === 'mp4' && view === 'post') }))} />
      {signedIn ? <button type="button" className="cm-pill" disabled={state.busy} onClick={go}>{state.busy ? e.xWorking : e.xGo}</button> : <><p className="ce-note">{e.xSignIn}</p><a className="cm-pill" href={loginUrl}>{e.signIn}</a></>}
      {state.error && <p className="cr-error" role="alert">{state.error}</p>}
    </Dialog>
  )
}

type ShopKind = 'pick' | 'all' | 'look' | 'ai'
type Place = 'top' | 'bottom' | 'photos'
export function ShopDialog({ e, d, lang, kit, view, at, sel, name, style, signedIn, loginUrl, onClose }: Common) {
  const [shops, setShops] = useState<{ id: string; name: string }[] | null>(null)
  const [price, setPrice] = useState<number | null>(null)
  const [shop, setShop] = useState('')
  const [kind, setKind] = useState<ShopKind>(sel.length ? 'pick' : 'all')
  const [place, setPlace] = useState<Place>('top')
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: { text: string; url: string } }>({})
  const picture = kind === 'pick' || kind === 'all'
  useEffect(() => {
    if (!signedIn) return
    api<{ shops: { id: string; name: string }[]; restyle: number }>('/api/creator/shop').then((r) => { const l = r.ok ? r.data.shops : []; setShops(l); setShop(l[0]?.id ?? ''); if (r.ok) setPrice(r.data.restyle) })
  }, [signedIn])
  async function go() {
    setState({ busy: true })
    const r = await api<{ url: string; said: string | null }>('/api/creator/shop', 'POST', { shop, kind, place, kit, view, at, lang, ids: kind === 'pick' ? sel : [], name: name.trim() || e.namePh, style })
    setState(r.ok ? { done: { text: !picture ? [r.data.said, e.sLookDone].filter(Boolean).join(' ') : place === 'photos' ? e.sPicDone : e.sHomeDone, url: r.data.url } } : { error: errorText(d, r.code) })
  }
  return (
    <Dialog title={e.sTitle} onClose={onClose}>
      <p className="ce-note">{e.sLead}</p>
      {!signedIn ? <a className="cm-pill" href={loginUrl}>{e.signIn}</a> : shops && !shops.length ? <><p>{e.sNone}</p><a className="cm-pill" href={appHref('/new')}>{e.sMake}</a></> : state.done ? (
        <><p role="status"><b>{state.done.text}</b></p><a className="cm-pill" href={appHref(state.done.url)}>{e.sOpen}</a></>
      ) : <>
        <label className="ce-lab">{e.sPick}<select className="cr-field" value={shop} disabled={!shops} onChange={(ev) => setShop(ev.target.value)}>{shops?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <Choice name={e.sTitle} value={kind} onChange={setKind} options={(['pick', 'all', 'look', 'ai'] as const).map((id) => ({ id, words: e.sKinds[id], off: id === 'pick' && !sel.length, more: id === 'ai' && price ? e.aiPrice.replace('{c}', creditsIn(e, price)) : undefined }))} />
        {picture && <div className="ce-where"><p className="ce-lab">{e.sWhere}</p><Seg label={e.sWhere} value={place} onChange={setPlace} options={(['top', 'bottom', 'photos'] as const).map((id) => [id, e.sPlaces[id][0]] as const)} /><p className="ce-note" aria-live="polite">{e.sPlaces[place][1]}</p></div>}
        <button type="button" className="cm-pill" disabled={state.busy || !shop} onClick={go}>{state.busy ? e.sWorking : e.sGo}</button>
        {state.busy && kind === 'ai' && <p className="ce-note" role="status">{e.sWorkingAi}</p>}
      </>}
      {state.error && <p className="cr-error" role="alert">{state.error}</p>}
    </Dialog>
  )
}
