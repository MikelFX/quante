'use client'

// Content Creator — "My designs": the owner's designs as live cards (use, edit, duplicate, share by
// link, offer in the library, delete) and the AssetraDigital presets to start from. Editing and
// offering open in place of the list.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { creatorCopy } from '../copy'
import { designCopy, errorText, presetWords } from '../copy-design'
import { KitPreview } from '../KitPreview'
import { SAMPLE_SECONDS, backdropFor, canvasOf, sampleTexts } from '../samples'
import { DesignEditor, emptyDraft, type Draft, type SavedDesign } from './DesignEditor'
import { ListingPanel } from './ListingPanel'
import { api } from './useAssets'

type Lang = 'cs' | 'en'
type Open = { kind: 'edit'; draft: Draft; known: SavedDesign['assets']; refUrls?: Record<string, string> } | { kind: 'offer'; design: SavedDesign }

const draftOf = (x: SavedDesign): Draft => ({
  id: x.id, name: x.name, description: x.description, style: x.style, colors: x.colors, tone: x.tone, formats: x.formats, bans: x.bans, references: x.references, captionStyle: x.captionStyle,
  language: x.language, category: x.category, visibility: x.visibility, kit: x.kit,
})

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

export function DesignsClient({ lang, startNew, shared, head }: { lang: Lang; startNew: boolean; shared: string | null; head: React.ReactNode }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const [list, setList] = useState<{ own: SavedDesign[]; presets: SavedDesign[]; ready: boolean } | null>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const [sharedDesign, setSharedDesign] = useState<SavedDesign | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await api<{ own: SavedDesign[]; presets: SavedDesign[]; ready: boolean }>('/api/creator/designs')
    setList(r.ok ? r.data : { own: [], presets: [], ready: false })
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount (and pick up a draft handed over from /creator)
    load()
    if (startNew) {
      const saved = sessionStorage.getItem('creator:design:draft')
      sessionStorage.removeItem('creator:design:draft')
      let extra: Partial<Draft> = {}
      try { extra = saved ? JSON.parse(saved) : {} } catch {}
      setOpen({ kind: 'edit', draft: { ...emptyDraft(lang), ...extra }, known: {} })
    }
    if (shared) api<{ design: SavedDesign }>(`/api/creator/designs/shared/${encodeURIComponent(shared)}`).then((r) => r.ok && setSharedDesign({ ...r.data.design, id: 'shared' }))
  }, [load, startNew, shared, lang])

  async function edit(id: string) {
    setMsg(null)
    const r = await api<{ design: SavedDesign; refUrls?: Record<string, string> }>(`/api/creator/designs/${id}`)
    if (!r.ok) { setMsg(errorText(d, r.code)); return }
    setOpen({ kind: 'edit', draft: draftOf(r.data.design), known: r.data.design.assets, refUrls: r.data.refUrls })
    scrollTo({ top: 0 })
  }

  async function act(x: SavedDesign, op: 'duplicate' | 'delete' | 'share' | 'unshare', then?: 'edit') {
    setMsg(null)
    if (op === 'delete' && !confirm(t.dDeleteConfirm)) return
    const r = op === 'duplicate' ? await api<{ design: SavedDesign }>(`/api/creator/designs/${x.id}/duplicate`, 'POST')
      : op === 'delete' ? await api<{ design?: SavedDesign }>(`/api/creator/designs/${x.id}`, 'DELETE')
      : await api<{ design?: SavedDesign }>(`/api/creator/designs/${x.id}`, 'PATCH', { ...draftOf(x), visibility: op === 'share' ? 'link' : 'private' })
    if (!r.ok) setMsg(errorText(d, r.code))
    else if (then && r.data.design) await edit(r.data.design.id)
    load()
  }

  function copyLink(x: SavedDesign) {
    if (!x.shareToken) return
    navigator.clipboard.writeText(`${location.origin}/creator?share=${x.shareToken}`)
    setCopied(x.id); setTimeout(() => setCopied(null), 1500)
  }

  if (open?.kind === 'edit') return <DesignEditor lang={lang} initial={open.draft} known={open.known} refUrls={open.refUrls} onClose={() => { setOpen(null); load() }} onSaved={() => load()} />
  if (open?.kind === 'offer') return <ListingPanel lang={lang} design={open.design} onClose={() => setOpen(null)} />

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
          <button type="button" onClick={() => { setOpen({ kind: 'edit', draft: emptyDraft(lang), known: {} }); scrollTo({ top: 0 }) }}><b aria-hidden>+</b>{t.dNew}<small>{list?.own.length === 0 ? t.dEmpty : t.dNewNote}</small></button>
        </li>
        {list?.own.map((x) => (
          <DesignCard key={x.id} design={x} lang={lang} meta={<p className="cr-meta">{t.tones[x.tone]} · {t.cats[x.category]} · {x.uses} {t.dUses}</p>}>
            <div className="cr-actions">
              <a className="cm-pill sm" href={`/creator?design=${x.id}`}>{t.dUse}</a>
              <button type="button" className="cm-pill plain sm" onClick={() => edit(x.id)}>{t.dEdit}</button>
            </div>
            <button type="button" className="cr-link" onClick={() => { setOpen({ kind: 'offer', design: x }); scrollTo({ top: 0 }) }}>{d.offer}</button>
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
          <DesignCard key={x.id} design={{ ...x, name: presetWords(d, x)[0] }} lang={lang} meta={<p className="cr-meta">{presetWords(d, x)[1]}</p>}>
            <div className="cr-actions">
              <a className="cm-pill plain sm" href={`/creator?design=${x.id}`}>{t.dUse}</a>
              <button type="button" className="cr-link" onClick={() => act(x, 'duplicate', 'edit')}>{d.makeOwn}</button>
            </div>
          </DesignCard>
        ))}
      </ul>
    </div>
  )
}
