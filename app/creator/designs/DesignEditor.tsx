'use client'

// Content Creator — the design editor: four tabs of choices on the left, the live preview on the
// right (on phones it stays on top while one scrolls the choices). Everything is one design: font,
// text style, logo, own graphics and the style in words are saved together.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_KIT, normalizeKit, type DesignKit, type GraphicSlot } from '@/lib/creator/kit'
import { DESIGN_LIMITS, FORMAT_IDS, type Design } from '@/lib/creator/model'
import { creatorCopy } from '../copy'
import { designCopy, errorText } from '../copy-design'
import { KitPreview, type Backdrop, type PreviewAssets } from '../KitPreview'
import { BACKDROPS, SAMPLE_SECONDS, canvasOf, sampleTexts } from '../samples'
import { GraphicsPanel, LogoPanel, StylePanel, TextPanel, withGraphic, type PanelProps } from './panels'
import { api, isOpen, useAssets } from './useAssets'

export type Draft = Omit<Design, 'fonts' | 'visibility'> & { id?: string; visibility: string }
export interface SavedDesign extends Design { id: string; preset: boolean; own: boolean; shareToken: string | null; uses: number; version: number; assets: PreviewAssets }

export const emptyDraft = (lang: 'cs' | 'en'): Draft => ({
  name: '', description: '', style: designCopy(lang).defaultStyle, colors: ['#1d1b18', '#ff5e24', '#faf6ee'], tone: 'calm', formats: [...FORMAT_IDS], bans: '', references: [],
  captionStyle: '', language: lang, category: 'other', visibility: 'private', kit: DEFAULT_KIT,
})

const TABS = ['text', 'logo', 'graphics', 'style'] as const

export function DesignEditor({ lang, initial, known, refUrls, onClose, onSaved }: { lang: 'cs' | 'en'; initial: Draft; known: PreviewAssets; refUrls?: Record<string, string>; onClose: () => void; onSaved: (d: SavedDesign) => void }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const [draft, setDraft] = useState<Draft>(initial)
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]>('text')
  const [rights, setRights] = useState(false)
  const [urls, setUrls] = useState<Record<string, string>>(refUrls ?? {})
  const [state, setState] = useState<{ busy?: boolean; error?: string; saved?: boolean }>({})
  const [view, setView] = useState<'reel' | 'post'>('reel')
  const [bg, setBg] = useState<Backdrop>(BACKDROPS[0])
  const [own, setOwn] = useState<Backdrop | null>(null)
  const [play, setPlay] = useState(true)
  const [trial, setTrial] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  const files = useAssets(known)

  const change = useCallback((f: (x: Draft) => Draft) => { setDraft(f); setDirty(true); setState({}) }, [])
  const set: PanelProps['set'] = (k, v) => change((x) => ({ ...x, [k]: v }))
  const part: PanelProps['part'] = (k, v) => change((x) => ({ ...x, kit: { ...x.kit, [k]: { ...x.kit[k], ...v } } }))
  const apply = useCallback((v: Partial<DesignKit>) => change((x) => ({ ...x, kit: { ...x.kit, ...v } })), [change])

  const kit = useMemo(() => normalizeKit(draft.kit, files.assets), [draft.kit, files.assets])
  const texts = useMemo(() => sampleTexts(d, trial.trim()), [d, trial])

  // A graphic that has just been drawn goes straight into the design.
  const waiting = useRef(new Set<string>())
  useEffect(() => {
    for (const i of files.items ?? []) {
      if (isOpen(i)) waiting.current.add(i.id)
      else if (waiting.current.delete(i.id) && i.status === 'ready') {
        // Reacts to an order finished on the server.
        change((x) => ({ ...x, kit: { ...x.kit, ...withGraphic(x.kit, i.slot as GraphicSlot, i.id) } }))
      }
    }
  }, [files.items, change])

  useEffect(() => {
    if (!dirty) return
    const stay = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', stay)
    return () => removeEventListener('beforeunload', stay)
  }, [dirty])

  async function save() {
    setState({ busy: true })
    const body = { ...draft, name: draft.name.trim() || d.newName }
    const r = await api<{ design: SavedDesign }>(draft.id ? `/api/creator/designs/${draft.id}` : '/api/creator/designs', draft.id ? 'PATCH' : 'POST', body)
    if (!r.ok) { setState({ error: errorText(d, r.code) }); if (r.code === 'fields') setTab('style'); return }
    setDirty(false)
    setDraft((x) => ({ ...x, id: r.data.design.id, name: r.data.design.name }))
    setState({ saved: true })
    onSaved(r.data.design)
  }

  function ownBackdrop(file: File) {
    const b = { src: URL.createObjectURL(file), video: file.type.startsWith('video/') }
    setOwn(b); setBg(b)
  }

  const panel: PanelProps = { lang, t, d, draft, kit, set, part, files, rights, setRights }
  return (
    <div className="cr-ed">
      <h1 className="cr-sr">{draft.name || d.newName}</h1>
      <div className="cr-ed-h">
        <button type="button" className="cr-link" onClick={() => { if (!dirty || confirm(d.unsaved)) onClose() }}>← {d.back}</button>
        <input className="cr-ed-name" aria-label={d.name} placeholder={d.namePh} maxLength={DESIGN_LIMITS.name} value={draft.name} onChange={(e) => set('name', e.target.value)} />
        <div className="cr-ed-save">
          <span role="status">{state.saved && !dirty ? d.saved : ''}</span>
          <button type="button" className="cm-pill sm" onClick={save} disabled={state.busy}>{state.busy ? d.saving : d.save}</button>
        </div>
        {state.error && <p className="cr-error" role="alert">{state.error}</p>}
      </div>

      <section className="cr-ed-view" aria-label={d.preview}>
        <div className="cr-ed-phone" data-view={view}>
          <KitPreview kit={kit} assets={files.assets} canvas={canvasOf(view)} texts={texts} seconds={view === 'reel' ? SAMPLE_SECONDS : 0} bg={bg} play={play} label={d.previewAlt} />
        </div>
        <div className="cr-ed-opts">
          <div className="cr-seg sm" role="group" aria-label={d.format}>
            {(['reel', 'post'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{d[v]}</button>)}
            {view === 'reel' && <button type="button" onClick={() => setPlay(!play)}>{play ? d.pause : d.play}</button>}
          </div>
          <div className="cr-bgs" role="group" aria-label={d.backdrop}>
            {[...BACKDROPS, ...(own && 'src' in own && !own.video ? [own] : [])].map((b) => <button key={b.src} type="button" aria-pressed={'src' in bg && bg.src === b.src} aria-label={d.backdrop} onClick={() => setBg(b)}><img src={b.src} alt="" /></button>)}
            <button type="button" className="cr-link" onClick={() => pick.current?.click()}>{d.ownBackdrop}</button>
            <input ref={pick} type="file" hidden accept="image/*,video/*" aria-label={d.ownBackdrop} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) ownBackdrop(f) }} />
          </div>
          <input className="cr-field cr-ed-trial" aria-label={d.trial} placeholder={d.trial} maxLength={70} value={trial} onChange={(e) => setTrial(e.target.value)} />
          <p className="cr-hint">{d.previewNote}</p>
        </div>
      </section>

      <section className="cr-card cr-ed-panel">
        <div className="cr-tabs" role="tablist" aria-label={draft.name || d.newName}>
          {TABS.map((x) => <button key={x} type="button" role="tab" id={`cr-tab-${x}`} aria-selected={tab === x} aria-controls="cr-tabpanel" onClick={() => setTab(x)}>{d.tabs[x]}</button>)}
        </div>
        <div role="tabpanel" id="cr-tabpanel" aria-labelledby={`cr-tab-${tab}`}>
          {tab === 'text' && <TextPanel {...panel} />}
          {tab === 'logo' && <LogoPanel {...panel} />}
          {tab === 'graphics' && <GraphicsPanel {...panel} apply={apply} />}
          {tab === 'style' && <StylePanel {...panel} urls={urls} setUrls={setUrls} />}
        </div>
      </section>
    </div>
  )
}
