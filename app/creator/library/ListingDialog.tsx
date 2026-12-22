'use client'

// Content Creator — one design of the library in detail: the live preview, what is in it, the price,
// getting it, rating it (only after making something with it) and reporting it.
import { useEffect, useRef, useState } from 'react'
import { appHref } from '@/lib/domains'
import { DEFAULT_KIT, type DesignKit } from '@/lib/creator/kit'
import type { PriceType } from '@/lib/creator/market'
import type { DesignCategory, FormatId, Tone } from '@/lib/creator/model'
import { creatorCopy, creditsOf } from '../copy'
import { designCopy, errorText, fill, type DesignCopy } from '../copy-design'
import { KitPreview, type PreviewAssets } from '../KitPreview'
import { SAMPLE_SECONDS, sampleTexts } from '../sample-words'
import { backdropFor, canvasOf } from '../samples'
import { api } from '../designs/useAssets'

export interface Listing {
  id: string; name: string; description: string; author: string; category: DesignCategory; tone: Tone; formats: FormatId[]; colors: string[]; fonts: string[]
  priceType: PriceType; price: number; uses: number; gets: number; rating: number | null; ratings: number
  kit: DesignKit; assets: PreviewAssets; style: string | null; own: boolean; has: boolean; myStars: number | null; mayRate: boolean
}

export function Price({ item, d, lang }: { item: Pick<Listing, 'priceType' | 'price'>; d: DesignCopy; lang: 'cs' | 'en' }) {
  return item.priceType === 'free' ? <b className="cr-tag free">{d.free}</b> : <b className="cr-tag">{creditsOf(item.price, lang)} <small>{item.priceType === 'one_time' ? d.once : d.perUse}</small></b>
}

export function ListingDialog({ id, lang, signedIn, first, onClose, onChange }: { id: string; lang: 'cs' | 'en'; signedIn: boolean; first: Listing | null; onClose: () => void; onChange: (x: Listing) => void }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const ref = useRef<HTMLDialogElement>(null)
  const [item, setItem] = useState<Listing | null>(first)
  const [state, setState] = useState<{ busy?: boolean; error?: string; code?: string; reported?: boolean }>({})
  const [reason, setReason] = useState<keyof typeof d.reasons>('copyright')
  const [note, setNote] = useState('')
  const [texts] = useState(() => sampleTexts(d))

  useEffect(() => {
    ref.current?.showModal()
    let off = false
    api<{ item: Listing }>(`/api/creator/library/${encodeURIComponent(id)}`).then((r) => { if (!off) { if (r.ok) setItem(r.data.item); else setState({ error: errorText(d, r.code ?? 'not_found') }) } })
    return () => { off = true }
  }, [id, d])

  async function op(body: Record<string, unknown>) {
    setState({ busy: true })
    const r = await api<{ item: Listing | null }>(`/api/creator/library/${id}`, 'POST', body)
    if (!r.ok) { setState({ error: errorText(d, r.code), code: r.code }); return }
    setState({ reported: body.op === 'report' })
    if (r.data.item) { setItem(r.data.item); onChange(r.data.item) }
  }

  const x = item
  return (
    <dialog ref={ref} className="cr-dialog" aria-label={x?.name ?? d.details} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="cr-dialog-in">
        <button type="button" className="cr-dialog-x" aria-label={d.close} onClick={() => ref.current?.close()}>×</button>
        <KitPreview kit={x?.kit ?? DEFAULT_KIT} assets={x?.assets ?? {}} canvas={canvasOf('reel')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(id, x?.kit ?? DEFAULT_KIT)} play={!!x} label={x?.name ?? ''} />
        {x ? (
          <div className="cr-dialog-b">
            <h2>{x.name}</h2>
            <p className="cr-meta">{d.by}: {x.author} · {t.cats[x.category]} · {t.tones[x.tone]}</p>
            <p className="cr-meta">{x.rating !== null ? `★ ${x.rating} (${x.ratings} ${d.ratings}) · ` : ''}{x.uses} {d.usesN}</p>
            {x.description && <p>{x.description}</p>}
            <p>{x.style ?? <span className="cr-muted">{d.hiddenStyle}</span>}</p>
            <div className="cr-sw" aria-hidden>{x.colors.map((c) => <i key={c} style={{ background: c }} />)}</div>
            <div className="cr-buy">
              <Price item={x} d={d} lang={lang} />
              {x.has || x.own ? <><a className="cm-pill sm" href={`/creator?make=1&design=${encodeURIComponent(`lib:${x.id}`)}`}>{d.useNow}</a><span className="cr-meta">{x.own ? d.yours : d.have}</span></>
                : signedIn ? <button type="button" className="cm-pill sm" disabled={state.busy} onClick={() => op({ op: 'get' })}>{x.priceType === 'free' ? d.getFree : x.priceType === 'one_time' ? fill(d.buy, { c: creditsOf(x.price, lang) }) : d.add}</button>
                : <a className="cm-pill sm" href={appHref(`/login?redirect_url=${encodeURIComponent(`/creator/library?d=${x.id}`)}`)}>{d.signInGet}</a>}
            </div>
            {x.priceType === 'per_use' && !x.own && <p className="cr-hint">{fill(d.addNote, { c: creditsOf(x.price, lang) })}</p>}
            {state.error && <p className="cr-error" role="alert">{state.error} {(state.code === 'insufficient_credits' || state.code === 'purchase_needed') && <a href={appHref('/billing')}>{t.buyCredits}</a>}</p>}
            <p className="cr-hint">{d.licence}</p>

            {x.has && !x.own && (
              <div className="cr-block">
                <h3>{d.rate}</h3>
                {x.mayRate ? (
                  <div className="cr-stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={x.myStars === n} data-on={n <= (x.myStars ?? 0) || undefined} aria-label={fill(d.stars, { n })} disabled={state.busy} onClick={() => op({ op: 'rate', stars: n })}>★</button>)}</div>
                ) : <p className="cr-hint">{d.rateNote}</p>}
              </div>
            )}
            {signedIn && !x.own && (
              <details className="cr-more">
                <summary>{d.report}</summary>
                {state.reported ? <p role="status">{d.reported}</p> : (
                  <form onSubmit={(e) => { e.preventDefault(); op({ op: 'report', reason, note }) }}>
                    <label className="cr-label" htmlFor="rep-why">{d.reportWhy}</label>
                    <select id="rep-why" className="cr-field" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>{(Object.keys(d.reasons) as (typeof reason)[]).map((r) => <option key={r} value={r}>{d.reasons[r]}</option>)}</select>
                    <label className="cr-label" htmlFor="rep-note">{d.reportNote}</label>
                    <textarea id="rep-note" className="cr-field" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                    <div className="cr-actions"><button type="submit" className="cm-pill plain sm" disabled={state.busy}>{d.reportSend}</button></div>
                  </form>
                )}
              </details>
            )}
          </div>
        ) : <div className="cr-dialog-b">{state.error && <p className="cr-error" role="alert">{state.error}</p>}</div>}
      </div>
    </dialog>
  )
}
