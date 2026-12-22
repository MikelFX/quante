'use client'

// Content Creator — "My Brand kits": the owner's designs as live cards (open in the editor, use for a
// post, duplicate, share by link, offer in the library, delete) and our own ones to start from.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { MIN_VISITS, type CreatorResults, type KitResult } from '@/lib/creator/ad'
import { creatorCopy } from '../copy'
import { adsCopy, numbersLine } from '../copy-ads'
import { designCopy, errorText, fill, presetWords } from '../copy-design'
import { KitPreview } from '../KitPreview'
import { SAMPLE_SECONDS, sampleTexts } from '../sample-words'
import { backdropFor, canvasOf } from '../samples'
import { draftOf, type SavedDesign } from '../drafts'
import { ListingPanel } from './ListingPanel'
import { api } from './useAssets'

type Lang = 'cs' | 'en'

/** A design as a card: one still moment of a real preview, playing while the mouse is over it. */
export function DesignCard({ design, lang, children, meta }: { design: Pick<SavedDesign, 'id' | 'name' | 'kit' | 'assets'>; lang: Lang; children?: React.ReactNode; meta?: React.ReactNode }) {
  const d = designCopy(lang)
  const [play, setPlay] = useState(false)
  const texts = useMemo(() => sampleTexts(d), [d])
  return (
    <li className="cr-dcard" onPointerEnter={(e) => e.pointerType === 'mouse' && setPlay(true)} onPointerLeave={() => setPlay(false)}>
      <KitPreview kit={design.kit} assets={design.assets} canvas={canvasOf('post')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(design.id, design.kit)} play={play} label={design.name} />
      <div className="cr-dcard-b">
        <h3>{design.name}</h3>
        {meta}
        {children}
      </div>
    </li>
  )
}

/** What the ads made with a Brand kit brought. Under MIN_VISITS it says so instead of a verdict. */
export function KitLine({ result, lang }: { result: KitResult; lang: Lang }) {
  const a = adsCopy(lang)
  const x = result.numbers
  return (
    <p className="cr-meta cr-adline">
      {result.verdict === 'best' && <b className="cr-tag free">{a.best}</b>}
      {fill(a.kitAds, { n: result.ads })}{x.visits || x.orders ? `, ${numbersLine(x, lang)}` : ''}{x.visits < MIN_VISITS ? ` (${a.kitFew})` : ''}
    </p>
  )
}

export function DesignsClient({ lang, shared, head }: { lang: Lang; shared: string | null; head: React.ReactNode }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const [list, setList] = useState<{ own: SavedDesign[]; presets: SavedDesign[]; ready: boolean } | null>(null)
  const [offer, setOffer] = useState<SavedDesign | null>(null)
  const [sharedDesign, setSharedDesign] = useState<SavedDesign | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [results, setResults] = useState<KitResult[]>([])
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await api<{ own: SavedDesign[]; presets: SavedDesign[]; ready: boolean }>('/api/creator/designs')
    setList(r.ok ? r.data : { own: [], presets: [], ready: false })
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount
    load()
    api<CreatorResults>('/api/creator/results').then((r) => { if (r.ok) setResults(r.data.kits) })
    if (shared) api<{ design: SavedDesign }>(`/api/creator/designs/shared/${encodeURIComponent(shared)}`).then((r) => r.ok && setSharedDesign({ ...r.data.design, id: 'shared' }))
  }, [load, shared])

  const edit = (id: string) => location.assign(`/creator?design=${id}`)

  async function act(x: SavedDesign, op: 'duplicate' | 'delete' | 'share' | 'unshare', then?: 'edit') {
    setMsg(null)
    if (op === 'delete' && !confirm(t.dDeleteConfirm)) return
    const r = op === 'duplicate' ? await api<{ design: SavedDesign }>(`/api/creator/designs/${x.id}/duplicate`, 'POST')
      : op === 'delete' ? await api<{ design?: SavedDesign }>(`/api/creator/designs/${x.id}`, 'DELETE')
      : await api<{ design?: SavedDesign }>(`/api/creator/designs/${x.id}`, 'PATCH', { ...draftOf(x), visibility: op === 'share' ? 'link' : 'private' })
    if (!r.ok) setMsg(errorText(d, r.code))
    else if (then && r.data.design) { edit(r.data.design.id); return }
    load()
  }

  function copyLink(x: SavedDesign) {
    if (!x.shareToken) return
    navigator.clipboard.writeText(`${location.origin}/creator?share=${x.shareToken}`)
    setCopied(x.id); setTimeout(() => setCopied(null), 1500)
  }

  const resultOf = (id: string) => { const r = results.find((k) => k.key === id); return r && <KitLine result={r} lang={lang} /> }

  if (offer) return <ListingPanel lang={lang} design={offer} onClose={() => setOffer(null)} />

  return (
    <div className="cr-lib">
      {head}
      {sharedDesign && (
        <section className="cr-card cr-shared">
          <KitPreview kit={sharedDesign.kit} assets={sharedDesign.assets} canvas={canvasOf('post')} texts={sampleTexts(d)} seconds={SAMPLE_SECONDS} bg={backdropFor('shared', sharedDesign.kit)} play label={sharedDesign.name} />
          <div>
            <h2>{t.dShared}: {sharedDesign.name}</h2>
            <p className="cr-muted">{t.dSharedLead}</p>
            <p>{sharedDesign.style}</p>
            <a className="cm-pill sm" href={`/creator?share=${encodeURIComponent(shared ?? '')}`}>{t.dUse}</a>
          </div>
        </section>
      )}
      {list && !list.ready && <p className="cr-error">{t.notReady}</p>}
      {msg && <p className="cr-error" role="alert">{msg}</p>}
      <div className="cr-lib-h"><h2>{t.myDesigns}</h2></div>
      <ul className="cr-cards">
        <li className="cr-dcard new">
          <a href="/creator?new=1"><b aria-hidden>+</b>{t.dNew}<small>{list?.own.length === 0 ? t.dEmpty : t.dNewNote}</small></a>
        </li>
        {list?.own.map((x) => (
          <DesignCard key={x.id} design={x} lang={lang} meta={<><p className="cr-meta">{t.tones[x.tone]} · {t.cats[x.category]} · {x.uses} {t.dUses}</p>{resultOf(x.id)}</>}>
            <div className="cr-actions">
              <a className="cm-pill sm" href={`/creator?design=${x.id}`}>{t.dEdit}</a>
              <a className="cm-pill plain sm" href={`/creator?make=1&design=${x.id}`}>{t.dUse}</a>
            </div>
            <button type="button" className="cr-link" onClick={() => { setOffer(x); scrollTo({ top: 0 }) }}>{d.offer}</button>
            {x.shareToken && <button type="button" className="cr-link" onClick={() => copyLink(x)}>{copied === x.id ? t.copied : t.dCopyLink}</button>}
            <details className="cr-dmore">
              <summary>{d.moreActions}</summary>
              <label className="cr-consent">
                <input type="checkbox" checked={x.visibility === 'link'} onChange={(e) => act(x, e.target.checked ? 'share' : 'unshare')} />
                <span>{t.dShareOn}</span>
              </label>
              <button type="button" className="cr-link" onClick={() => act(x, 'duplicate')}>{t.dDuplicate}</button>
              <button type="button" className="cr-link" onClick={() => act(x, 'delete')}>{t.dDelete}</button>
            </details>
          </DesignCard>
        ))}
      </ul>
      <div className="cr-lib-h"><h2>{d.fromAssetra}</h2><a className="cr-link" href="/creator/library">{d.lTitle}</a></div>
      <ul className="cr-cards">
        {list?.presets.map((x) => (
          <DesignCard key={x.id} design={{ ...x, name: presetWords(d, x)[0] }} lang={lang} meta={<><p className="cr-meta">{presetWords(d, x)[1]}</p>{resultOf(x.id)}</>}>
            <div className="cr-actions">
              <button type="button" className="cm-pill plain sm" onClick={() => act(x, 'duplicate', 'edit')}>{d.makeOwn}</button>
              <a className="cr-link" href={`/creator?make=1&design=${x.id}`}>{t.dUse}</a>
            </div>
          </DesignCard>
        ))}
      </ul>
    </div>
  )
}
