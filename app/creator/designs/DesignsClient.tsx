'use client'

// Design library: the owner's designs (create, edit, duplicate, delete, share by link) and the
// AssetraDigital presets (use or duplicate). A design is used by picking it on /creator.
import { useCallback, useEffect, useState } from 'react'
import { DESIGN_CATEGORIES, DESIGN_LIMITS, FORMAT_IDS, TONES, type FormatId } from '@/lib/creator/model'
import { creatorCopy } from '../copy'

interface DesignView {
  id: string; preset: boolean; own: boolean; shareToken: string | null; uses: number; version: number
  name: string; description: string; style: string; colors: string[]; fonts: string[]; tone: string; formats: FormatId[]
  bans: string; captionStyle: string; language: string; category: string; visibility: string
}
type Draft = Omit<DesignView, 'id' | 'preset' | 'own' | 'shareToken' | 'uses' | 'version'> & { id?: string }

const EMPTY: Draft = { name: '', description: '', style: '', colors: [], fonts: [], tone: 'calm', formats: [], bans: '', captionStyle: '', language: 'cs', category: 'other', visibility: 'private' }

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  return { ok: res.ok, data: await res.json().catch(() => ({})) }
}

export function DesignsClient({ lang, startNew, shared }: { lang: 'cs' | 'en'; startNew: boolean; shared: string | null }) {
  const t = creatorCopy(lang)
  const [list, setList] = useState<{ own: DesignView[]; presets: DesignView[]; ready: boolean } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [sharedDesign, setSharedDesign] = useState<DesignView | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await call('/api/creator/designs', 'GET')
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
      setDraft({ ...EMPTY, language: lang, ...extra })
    }
    if (shared) call(`/api/creator/designs/shared/${encodeURIComponent(shared)}`, 'GET').then((r) => r.ok && setSharedDesign(r.data.design))
  }, [load, startNew, shared, lang])

  async function save() {
    if (!draft) return
    setMsg(null)
    const r = draft.id ? await call(`/api/creator/designs/${draft.id}`, 'PATCH', draft) : await call('/api/creator/designs', 'POST', draft)
    if (!r.ok) { setMsg(r.data.error ?? t.error); return }
    setDraft(null); load()
  }

  async function act(d: DesignView, op: 'duplicate' | 'delete' | 'share' | 'unshare') {
    setMsg(null)
    if (op === 'delete' && !confirm(t.dDeleteConfirm)) return
    const r = op === 'duplicate' ? await call(`/api/creator/designs/${d.id}/duplicate`, 'POST')
      : op === 'delete' ? await call(`/api/creator/designs/${d.id}`, 'DELETE')
      : await call(`/api/creator/designs/${d.id}`, 'PATCH', { ...d, visibility: op === 'share' ? 'link' : 'private' })
    if (!r.ok) setMsg(r.data.error ?? t.error)
    load()
  }

  function copyLink(d: DesignView) {
    if (!d.shareToken) return
    navigator.clipboard.writeText(`${location.origin}/creator?share=${d.shareToken}`)
    setCopied(d.id); setTimeout(() => setCopied(null), 1500)
  }

  if (draft) return <DesignForm t={t} draft={draft} setDraft={setDraft} onSave={save} onCancel={() => setDraft(null)} msg={msg} />

  return (
    <div className="cr-lib">
      {sharedDesign && (
        <section className="cr-card cr-shared">
          <h2>{t.dShared}: {sharedDesign.name}</h2>
          <p className="cr-muted">{t.dSharedLead}</p>
          <Swatches colors={sharedDesign.colors} />
          <p>{sharedDesign.style}</p>
          <a className="cm-pill sm" href={`/creator?share=${encodeURIComponent(shared ?? '')}`}>{t.dUse}</a>
        </section>
      )}
      <div className="cr-lib-h">
        <h2>{t.myDesigns}</h2>
        <button type="button" className="cm-pill sm" onClick={() => setDraft({ ...EMPTY, language: lang })}>{t.dNew}</button>
      </div>
      {list && !list.ready && <p className="cr-error">{t.notReady}</p>}
      {list?.own.length === 0 && <p className="cr-muted">{t.dEmpty}</p>}
      <ul className="cr-cards">
        {list?.own.map((d) => (
          <li key={d.id} className="cr-card cr-design">
            <Swatches colors={d.colors} />
            <h3>{d.name}</h3>
            <p className="cr-muted">{d.description || d.style.slice(0, 140)}</p>
            <p className="cr-meta">{t.tones[d.tone as keyof typeof t.tones]}, {t.cats[d.category as keyof typeof t.cats].toLowerCase()}, {d.uses} {t.dUses}</p>
            <div className="cr-actions">
              <a className="cm-pill sm" href={`/creator?design=${d.id}`}>{t.dUse}</a>
              <button type="button" className="cm-pill plain sm" onClick={() => setDraft({ ...d })}>{t.dEdit}</button>
              <button type="button" className="cr-link" onClick={() => act(d, 'duplicate')}>{t.dDuplicate}</button>
              <button type="button" className="cr-link" onClick={() => act(d, 'delete')}>{t.dDelete}</button>
            </div>
            <label className="cr-consent">
              <input type="checkbox" checked={d.visibility === 'link'} onChange={(e) => act(d, e.target.checked ? 'share' : 'unshare')} />
              <span>{t.dShareOn}</span>
            </label>
            {d.shareToken && <button type="button" className="cr-link" onClick={() => copyLink(d)}>{copied === d.id ? t.copied : t.dCopyLink}</button>}
          </li>
        ))}
      </ul>
      <div className="cr-lib-h"><h2>{t.presets}</h2></div>
      <ul className="cr-cards">
        {list?.presets.map((d) => (
          <li key={d.id} className="cr-card cr-design">
            <Swatches colors={d.colors} />
            <h3>{d.name}</h3>
            <p className="cr-muted">{d.description}</p>
            <p className="cr-meta">{t.dPreset}, {t.tones[d.tone as keyof typeof t.tones]}</p>
            <div className="cr-actions">
              <a className="cm-pill sm" href={`/creator?design=${d.id}`}>{t.dUse}</a>
              <button type="button" className="cr-link" onClick={() => act(d, 'duplicate')}>{t.dDuplicate}</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="cr-muted cr-after">{t.dMarket}</p>
      {msg && <p className="cr-error" role="alert">{msg}</p>}
    </div>
  )
}

const Swatches = ({ colors }: { colors: string[] }) => colors.length ? <div className="cr-sw" aria-hidden>{colors.map((c) => <i key={c} style={{ background: c }} />)}</div> : null

function DesignForm({ t, draft, setDraft, onSave, onCancel, msg }: { t: ReturnType<typeof creatorCopy>; draft: Draft; setDraft: (d: Draft) => void; onSave: () => void; onCancel: () => void; msg: string | null }) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v })
  return (
    <form className="cr-card cr-form" onSubmit={(e) => { e.preventDefault(); onSave() }}>
      <h2>{draft.id ? t.dEdit : t.dNew}</h2>
      <label className="cr-label" htmlFor="d-name">{t.dName}</label>
      <input id="d-name" className="cr-field" required maxLength={DESIGN_LIMITS.name} value={draft.name} onChange={(e) => set('name', e.target.value)} />
      <label className="cr-label" htmlFor="d-desc">{t.dDesc}</label>
      <input id="d-desc" className="cr-field" maxLength={DESIGN_LIMITS.description} value={draft.description} onChange={(e) => set('description', e.target.value)} />
      <label className="cr-label" htmlFor="d-style">{t.dStyle}</label>
      <textarea id="d-style" className="cr-field" rows={4} required minLength={10} maxLength={DESIGN_LIMITS.style} value={draft.style} onChange={(e) => set('style', e.target.value)} placeholder={t.dStylePh} />
      <fieldset className="cr-set">
        <legend className="cr-label">{t.dColors}</legend>
        <div className="cr-colors">
          {draft.colors.map((c, i) => (
            <span key={i}>
              <input type="color" value={c} aria-label={`${t.dColors} ${i + 1}`} onChange={(e) => set('colors', draft.colors.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" aria-label={`${t.remove} ${c}`} onClick={() => set('colors', draft.colors.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
          {draft.colors.length < DESIGN_LIMITS.colors && <button type="button" className="cr-link" onClick={() => set('colors', [...draft.colors, '#e0317f'])}>{t.dAddColor}</button>}
        </div>
      </fieldset>
      <label className="cr-label" htmlFor="d-fonts">{t.dFonts}</label>
      <input id="d-fonts" className="cr-field" value={draft.fonts.join(', ')} onChange={(e) => set('fonts', e.target.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, DESIGN_LIMITS.fonts))} />
      <div className="cr-row">
        <div className="cr-set">
          <label className="cr-label" htmlFor="d-tone">{t.dTone}</label>
          <select id="d-tone" className="cr-field" value={draft.tone} onChange={(e) => set('tone', e.target.value)}>{TONES.map((x) => <option key={x} value={x}>{t.tones[x]}</option>)}</select>
        </div>
        <div className="cr-set">
          <label className="cr-label" htmlFor="d-cat">{t.dCategory}</label>
          <select id="d-cat" className="cr-field" value={draft.category} onChange={(e) => set('category', e.target.value)}>{DESIGN_CATEGORIES.map((x) => <option key={x} value={x}>{t.cats[x]}</option>)}</select>
        </div>
        <div className="cr-set">
          <label className="cr-label" htmlFor="d-lang">{t.dLang}</label>
          <select id="d-lang" className="cr-field" value={draft.language} onChange={(e) => set('language', e.target.value)}>{(['cs', 'en', 'sk', 'de'] as const).map((x) => <option key={x} value={x}>{t.langs[x]}</option>)}</select>
        </div>
      </div>
      <fieldset className="cr-set">
        <legend className="cr-label">{t.dFormats}</legend>
        <div className="cr-seg">
          {FORMAT_IDS.map((f) => (
            <label key={f} data-on={draft.formats.includes(f) || undefined}>
              <input type="checkbox" checked={draft.formats.includes(f)} onChange={(e) => set('formats', e.target.checked ? [...draft.formats, f] : draft.formats.filter((x) => x !== f))} />{t.formats[f][0]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="cr-label" htmlFor="d-bans">{t.dBans}</label>
      <textarea id="d-bans" className="cr-field" rows={2} maxLength={DESIGN_LIMITS.bans} value={draft.bans} onChange={(e) => set('bans', e.target.value)} />
      <label className="cr-label" htmlFor="d-cap">{t.dCaption}</label>
      <textarea id="d-cap" className="cr-field" rows={2} maxLength={DESIGN_LIMITS.captionStyle} value={draft.captionStyle} onChange={(e) => set('captionStyle', e.target.value)} />
      <label className="cr-consent">
        <input type="checkbox" checked={draft.visibility === 'link'} onChange={(e) => set('visibility', e.target.checked ? 'link' : 'private')} />
        <span>{t.dShareOn}</span>
      </label>
      <div className="cr-actions">
        <button type="submit" className="cm-pill sm">{t.dSave}</button>
        <button type="button" className="cr-link" onClick={onCancel}>{t.dCancel}</button>
      </div>
      {msg && <p className="cr-error" role="alert">{msg}</p>}
    </form>
  )
}
