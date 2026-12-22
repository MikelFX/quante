'use client'

// Content Creator — offering a design in the library: the author's name, free or for credits, the
// rules, and afterwards where it stands and what it earned. The split is market.ts, never typed here.
import { useEffect, useState } from 'react'
import { kitForOthers } from '@/lib/creator/kit'
import { LIBRARY_FEE, PAYOUT_DAYS, PRICE_LIMITS, PRICE_TYPES, split, type ListingStatus, type PriceType } from '@/lib/creator/market'
import { creditsOf } from '../copy'
import { designCopy, errorText, fill } from '../copy-design'
import { KitPreview } from '../KitPreview'
import { SAMPLE_SECONDS, sampleTexts } from '../sample-words'
import { backdropFor, canvasOf } from '../samples'
import { Seg, Tick } from './bits'
import type { SavedDesign } from '../drafts'
import { api } from './useAssets'

interface Listing { id: string; status: ListingStatus; waiting: boolean; author: string; priceType: PriceType; price: number; uses: number; gets: number; rating: number | null; ratings: number; note: string | null; earned: number; onTheWay: number }

export function ListingPanel({ lang, design, onClose }: { lang: 'cs' | 'en'; design: SavedDesign; onClose: () => void }) {
  const d = designCopy(lang)
  const [listing, setListing] = useState<Listing | null | undefined>(undefined)
  const [author, setAuthor] = useState('')
  const [type, setType] = useState<PriceType>('free')
  const [credits, setCredits] = useState(20)
  const [terms, setTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [texts] = useState(() => sampleTexts(d))
  const url = `/api/creator/designs/${design.id}/listing`

  useEffect(() => {
    let off = false
    api<{ listing: Listing | null }>(url).then((r) => {
      if (off) return
      const l = r.ok ? r.data.listing : null
      setListing(l)
      if (l) { setAuthor(l.author); setType(l.priceType); if (l.price) setCredits(l.price) }
    })
    return () => { off = true }
  }, [url])

  async function send(method: 'PUT' | 'DELETE') {
    if (method === 'DELETE' && !confirm(d.oWithdrawSure)) return
    setBusy(true); setError(null)
    const r = await api<{ listing: Listing | null }>(url, method, method === 'PUT' ? { author, type, credits, terms } : undefined)
    setBusy(false)
    if (!r.ok) { setError(errorText(d, r.code)); return }
    setListing(r.data.listing); setTerms(false)
  }

  const limits = type === 'free' ? null : PRICE_LIMITS[type]
  const price = limits ? Math.min(limits.max, Math.max(limits.min, Math.round(credits) || limits.min)) : 0
  const share = split(price)
  const live = listing && listing.status !== 'withdrawn'
  return (
    <div className="cr-offer">
      <button type="button" className="cr-link" onClick={onClose}>← {d.back}</button>
      <div className="cr-offer-in">
        <KitPreview kit={kitForOthers(design.kit, design.assets)} assets={design.assets} canvas={canvasOf('reel')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(design.id, design.kit)} play label={design.name} />
        <form className="cr-card" onSubmit={(e) => { e.preventDefault(); send('PUT') }}>
          <h1>{d.oTitle}: {design.name}</h1>
          <p className="cr-muted">{d.oLead}</p>
          {live && (
            <div className="cr-state" data-status={listing.status}>
              <b>{d.oStatus[listing.status]}</b>
              {listing.status === 'approved' && listing.waiting && <p>{d.oWaiting}</p>}
              {listing.note && <p>{d.oNote}: {listing.note}</p>}
              {listing.status === 'approved' && (
                <dl>
                  <div><dt>{d.oGets}</dt><dd>{listing.gets}</dd></div>
                  <div><dt>{d.oUses}</dt><dd>{listing.uses}</dd></div>
                  {listing.rating !== null && <div><dt>{d.ratings}</dt><dd>★ {listing.rating} ({listing.ratings})</dd></div>}
                  {(listing.priceType !== 'free' || listing.earned > 0 || listing.onTheWay > 0) && <><div><dt>{d.oEarned}</dt><dd>{listing.earned}</dd></div><div><dt>{d.oOnWay}</dt><dd>{listing.onTheWay}</dd></div></>}
                </dl>
              )}
            </div>
          )}
          {listing !== undefined && listing?.status !== 'removed' && (
            <>
              <label className="cr-label" htmlFor="o-author">{d.oAuthor}</label>
              <input id="o-author" className="cr-field" required minLength={2} maxLength={40} placeholder={d.oAuthorPh} value={author} onChange={(e) => setAuthor(e.target.value)} />
              <Seg label={d.oPrice} value={type} options={PRICE_TYPES.map((x) => [x, d.oTypes[x]] as const)} onChange={setType} note={d.oTypeNote[type]} />
              {limits && (
                <>
                  <label className="cr-label" htmlFor="o-price">{d.oCredits} ({limits.min}–{limits.max})</label>
                  <input id="o-price" className="cr-field cr-num" type="number" inputMode="numeric" min={limits.min} max={limits.max} value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
                  <p className="cr-split"><span>{d.oYou} <b>{creditsOf(share.author, lang)}</b></span><span>{d.oFee} <b>{share.fee}</b> ({Math.round(LIBRARY_FEE * 100)} %)</span></p>
                  <p className="cr-hint">{fill(d.oPayout, { days: PAYOUT_DAYS })}</p>
                </>
              )}
              <p className="cr-hint">{d.oRules}</p>
              <Tick checked={terms} onChange={setTerms}>{d.oTerms}</Tick>
              <div className="cr-actions">
                <button type="submit" className="cm-pill sm" disabled={busy || !terms || author.trim().length < 2}>{live && listing.status !== 'rejected' ? d.oUpdate : d.oSend}</button>
                {live && <button type="button" className="cr-link" disabled={busy} onClick={() => send('DELETE')}>{d.oWithdraw}</button>}
              </div>
            </>
          )}
          {error && <p className="cr-error" role="alert">{error}</p>}
        </form>
      </div>
    </div>
  )
}
