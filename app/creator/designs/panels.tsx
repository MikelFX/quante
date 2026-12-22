'use client'

// Content Creator — the four parts of the design editor: font and text, logo, graphics, style.
import { useRef, useState } from 'react'
import { FONT_LIBRARY } from '@/lib/creator/font-metrics'
import { FULL_SET, IDEA_MAX, graphicQuote } from '@/lib/creator/graphics'
import { GRAPHIC_SLOTS, LOGO_BACKS, LOGO_WHEN, TEXT_LOOKS, TEXT_MOTIONS, TEXT_PLACES, TEXT_SIZES, type AssetSlot, type DesignKit, type GraphicSlot, type TextLook } from '@/lib/creator/kit'
import { uploadKind } from '@/lib/creator/kit-files'
import { fontFamily } from '@/lib/creator/kit-dom'
import { CAPTION_LANGS, DESIGN_CATEGORIES, DESIGN_LIMITS, FORMAT_IDS, INPUT_LIMITS, TONES } from '@/lib/creator/model'
import { creditsOf, type CreatorCopy } from '../copy'
import { errorText, type DesignCopy } from '../copy-design'
import { KitFonts } from '../KitPreview'
import { BADGE_KINDS, BUTTON_KINDS, ColorField, FRAME_KINDS, Mini, PlacePicker, Seg, Slider, Tick, Tiles } from './bits'
import type { Draft } from './DesignEditor'
import { api, isOpen, type Item, type useAssets } from './useAssets'

export interface PanelProps {
  lang: 'cs' | 'en'
  t: CreatorCopy
  d: DesignCopy
  draft: Draft
  kit: DesignKit
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void
  part: <K extends keyof DesignKit>(k: K, v: Partial<DesignKit[K]>) => void
  files: ReturnType<typeof useAssets>
  rights: boolean
  setRights: (v: boolean) => void
}

const words = <T extends string>(list: readonly T[], map: Record<T, string>) => list.map((x) => [x, map[x]] as const)
const quick = (draft: Draft) => [...draft.colors, '#ffffff', '#0d0c0b', '#faf6ee', '#e0317f', '#ffe14d']

// ─── Uploading ───────────────────────────────────────────────────────────────────────────────────
/** One upload button with its hint, the rights box and what went wrong. */
function Upload({ slot, label, hint, cut, p, onDone }: { slot: AssetSlot; label: string; hint: string; cut?: boolean; p: PanelProps; onDone: (i: Item) => void }) {
  const { d, files, rights, setRights } = p
  const input = useRef<HTMLInputElement>(null)
  const [cutOut, setCutOut] = useState(false)
  const [state, setState] = useState<{ busy?: boolean; error?: string; missing?: string }>({})
  const exts: readonly string[] = uploadKind(slot).exts
  const accept = [...exts.map((e) => `.${e}`), ...(exts.includes('jpg') ? ['.jpeg'] : []), ...(slot === 'font' || slot === 'logoMotion' ? [] : ['.svg'])].join(',')
  async function take(file: File) {
    setState({ busy: true })
    const r = await files.upload(slot, file, cutOut)
    if (!r.ok) { setState({ error: errorText(d, r.code) }); return }
    setState({ missing: r.data.missing })
    onDone(r.data.asset)
  }
  return (
    <div className="cr-up">
      <button type="button" className="cm-pill plain sm" disabled={state.busy || !files.ready} onClick={() => (rights ? input.current?.click() : setState({ error: d.rightsFirst }))}>{state.busy ? d.uploading : label}</button>
      <p className="cr-hint">{hint}</p>
      <input ref={input} type="file" hidden accept={accept} aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(f) }} />
      {cut && <Tick checked={cutOut} onChange={setCutOut}>{d.cutOut}</Tick>}
      <Tick checked={rights} onChange={(v) => { setRights(v); setState({}) }}>{d.rights}</Tick>
      {!files.ready && <p className="cr-error">{d.errors.not_ready}</p>}
      {state.error && <p className="cr-error" role="alert">{state.error}</p>}
      {state.missing && <p className="cr-warn" role="status">{d.missing} <b>{state.missing}</b> {d.missingNote}</p>}
    </div>
  )
}

/** The files of one slot: pick one, or delete it. */
function Shelf({ slot, value, p, onPick }: { slot: AssetSlot; value: string | null; p: PanelProps; onPick: (id: string | null) => void }) {
  const { d, files } = p
  const list = (files.items ?? []).filter((i) => i.slot === slot)
  if (!list.length) return null
  return (
    <ul className="cr-shelf">
      {list.map((i) => (
        <li key={i.id} data-on={value === i.id || undefined} data-status={i.status}>
          {i.status === 'ready' && i.url ? (
            <button type="button" className="cr-shelf-i" aria-pressed={value === i.id} aria-label={`${value === i.id ? d.used : d.use}: ${i.name || d.mine}`} onClick={() => onPick(value === i.id ? null : i.id)}><img src={i.url} alt="" /></button>
          ) : (
            <span className="cr-shelf-i" role="status">{isOpen(i) ? <><i className="cr-spin" aria-hidden />{d.drawing}</> : d.drawFailed}</span>
          )}
          {!isOpen(i) && <button type="button" className="cr-shelf-x" aria-label={`${d.del}: ${i.name || d.mine}`} onClick={() => { if (confirm(d.delAsset)) { if (value === i.id) onPick(null); files.remove(i.id) } }}>×</button>}
        </li>
      ))}
    </ul>
  )
}

// ─── Font and text ───────────────────────────────────────────────────────────────────────────────
function FontPicker({ value, onChange, p }: { value: string; onChange: (id: string) => void; p: PanelProps }) {
  const own = (p.files.items ?? []).filter((i) => i.slot === 'font' && i.status === 'ready')
  return (
    <>
      {FONT_LIBRARY.map((f) => <style key={f.id} href={`kn-${f.id}`} precedence="default">{`@font-face{font-family:"kn-${f.id}";src:url("/creator/fonts/${f.id}-name.woff2");font-display:swap}`}</style>)}
      <KitFonts refs={own.map((i) => i.id)} assets={p.files.assets} />
      <div className="cr-fonts">
        {own.map((i) => (
          <span key={i.id} className="cr-font-own">
            <button type="button" aria-pressed={value === i.id} onClick={() => onChange(i.id)} ><b style={{ fontFamily: `"${fontFamily(i.id)}", sans-serif` }} aria-hidden>Aa Řž 12</b>{i.name}</button>
            <button type="button" className="cr-shelf-x" aria-label={`${p.d.del}: ${i.name}`} onClick={() => { if (confirm(p.d.delAsset)) { if (value === i.id) onChange('archivo'); p.files.remove(i.id) } }}>×</button>
          </span>
        ))}
        {FONT_LIBRARY.map((f) => (
          <button key={f.id} type="button" aria-pressed={value === f.id} onClick={() => onChange(f.id)} ><b style={{ fontFamily: `"kn-${f.id}", sans-serif` }} aria-hidden>Aa Řž 12</b>{f.name}</button>
        ))}
      </div>
    </>
  )
}

export function TextPanel(p: PanelProps) {
  const { d, kit, part, draft, files } = p
  const x = kit.text
  const plated = x.look !== 'plain' && x.look !== 'shadow' && x.look !== 'own'
  const looks = TEXT_LOOKS.filter((l) => l !== 'own' || x.asset)
  return (
    <>
      <h3 className="cr-label">{d.headingFont}</h3>
      <FontPicker p={p} value={x.heading} onChange={(id) => part('text', { heading: id })} />
      <Upload p={p} slot="font" label={d.uploadFont} hint={d.fontHint} onDone={(i) => part('text', { heading: i.id })} />
      <Tiles<TextLook> label={d.look} value={x.look} options={words(looks, d.looks)} onChange={(look) => part('text', { look })}>
        {(look, w) => <Mini part="text" kit={{ ...kit, text: { ...x, look } }} assets={files.assets} words={d.sample.tile} label={w} />}
      </Tiles>
      <div className="cr-row">
        <ColorField label={d.textColor} value={x.color} quick={quick(draft)} onChange={(color) => part('text', { color })} />
        {plated && <ColorField label={d.backColor} value={x.back} quick={quick(draft)} onChange={(back) => part('text', { back })} />}
      </div>
      <div className="cr-row">
        <Seg label={d.size} value={x.size} options={words(TEXT_SIZES, d.sizes)} onChange={(size) => part('text', { size })} />
        <Seg label={d.place} value={x.place} options={words(TEXT_PLACES, d.places)} onChange={(place) => part('text', { place })} />
      </div>
      <Seg label={d.align} value={x.align} options={words(['left', 'center'] as const, d.aligns)} onChange={(align) => part('text', { align })} />
      <Tick checked={x.upper} onChange={(upper) => part('text', { upper })}>{d.upper}</Tick>
      <Seg label={d.motion} value={x.motion} options={words(TEXT_MOTIONS, d.motions)} onChange={(motion) => part('text', { motion })} note={d.motionNote} />
      <details className="cr-more">
        <summary>{d.bodyFont}</summary>
        <FontPicker p={p} value={x.body} onChange={(id) => part('text', { body: id })} />
      </details>
    </>
  )
}

// ─── Logo ────────────────────────────────────────────────────────────────────────────────────────
export function LogoPanel(p: PanelProps) {
  const { d, kit, part } = p
  const x = kit.logo
  return (
    <>
      {!x.still && !x.motion && <p className="cr-muted">{d.noLogo}</p>}
      <div className="cr-two">
        <section>
          <h3 className="cr-label">{d.still}</h3>
          <Shelf p={p} slot="logo" value={x.still} onPick={(still) => part('logo', { still, ...(still ? {} : { show: x.motion ? 'motion' : 'still' }) })} />
          <Upload p={p} slot="logo" cut label={d.upload} hint={d.stillHint} onDone={(i) => part('logo', { still: i.id })} />
        </section>
        <section>
          <h3 className="cr-label">{d.moving}</h3>
          <Shelf p={p} slot="logoMotion" value={x.motion} onPick={(motion) => part('logo', { motion, show: motion ? 'motion' : 'still' })} />
          <Upload p={p} slot="logoMotion" cut label={d.upload} hint={d.movingHint} onDone={(i) => part('logo', { motion: i.id, show: 'motion' })} />
        </section>
      </div>
      {(x.still || x.motion) && (
        <>
          {x.still && x.motion && <Seg label={d.inVideo} value={x.show} options={[['still', d.showStill], ['motion', d.showMotion]]} onChange={(show) => part('logo', { show })} note={d.photoNote} />}
          <div className="cr-row">
            <PlacePicker label={d.place} value={x.place} words={d.corners} onChange={(place) => part('logo', { place })} />
            <Slider label={d.size} value={x.size} min={8} max={45} onChange={(size) => part('logo', { size })} />
          </div>
          <Seg label={d.plate} value={x.back} options={words(LOGO_BACKS, d.plates)} onChange={(back) => part('logo', { back })} />
          <Seg label={d.when} value={x.when} options={words(LOGO_WHEN, d.whens)} onChange={(when) => part('logo', { when })} />
        </>
      )}
    </>
  )
}

// ─── Graphics ────────────────────────────────────────────────────────────────────────────────────
/** Puts a graphic into the kit (or takes it out). */
export function withGraphic(kit: DesignKit, slot: GraphicSlot, id: string | null): Partial<DesignKit> {
  if (slot === 'character') return { character: { ...kit.character, asset: id } }
  if (slot === 'headline') return { text: { ...kit.text, asset: id, look: id ? 'own' : kit.text.look === 'own' ? 'shadow' : kit.text.look } }
  if (slot === 'frame') return { frame: { ...kit.frame, asset: id, kind: id ? 'own' : 'none' } }
  if (slot === 'badge') return { badge: { ...kit.badge, asset: id, kind: id ? 'own' : 'circle' } }
  if (slot === 'button') return { button: { ...kit.button, asset: id, kind: id ? 'own' : 'pill' } }
  return { end: { ...kit.end, asset: id, kind: id ? 'own' : 'none' } }
}
export const graphicOf = (kit: DesignKit, slot: GraphicSlot): string | null =>
  slot === 'character' ? kit.character.asset : slot === 'headline' ? (kit.text.look === 'own' ? kit.text.asset : null) : kit[slot].kind === 'own' ? kit[slot].asset : null

/** What the slot chooser draws: the design's own part, or an example where the design has none. */
const slotKit = (kit: DesignKit): DesignKit => ({
  ...kit, frame: kit.frame.kind === 'none' ? { ...kit.frame, kind: FRAME_KINDS.find((x) => x !== 'none') ?? 'none' } : kit.frame,
  badge: kit.badge.kind === 'none' ? { ...kit.badge, kind: 'circle' } : kit.badge, button: kit.button.kind === 'none' ? { ...kit.button, kind: 'pill' } : kit.button,
  end: kit.end.kind === 'none' ? { ...kit.end, kind: 'color' } : kit.end,
})

function DrawBox({ slots, ph, p }: { slots: GraphicSlot[]; ph: string; p: PanelProps }) {
  const { d, files, kit, draft } = p
  const [idea, setIdea] = useState('')
  const [keep, setKeep] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const like = GRAPHIC_SLOTS.filter((s) => slots.length === 1 && s !== slots[0]).map((s) => graphicOf(kit, s)).find((x) => !!x) ?? null
  async function go() {
    setBusy(true); setError(null)
    const r = await files.draw({ slots, idea, style: draft.style, colors: draft.colors, like: keep ? like : null })
    setBusy(false)
    if (!r.ok) setError(errorText(d, r.code))
  }
  return (
    <div className="cr-draw">
      <label className="cr-label" htmlFor={`cr-idea-${slots[0]}-${slots.length}`}>{d.draw}: {d.idea.toLowerCase()}</label>
      <textarea id={`cr-idea-${slots[0]}-${slots.length}`} className="cr-field" rows={2} maxLength={IDEA_MAX} value={idea} placeholder={ph} onChange={(e) => setIdea(e.target.value)} />
      {like && <Tick checked={keep} onChange={setKeep}>{d.keepStyle}</Tick>}
      <div className="cr-actions">
        <button type="button" className="cm-pill plain sm" disabled={busy || !!files.batch || !files.ready || idea.trim().length < 3} onClick={go}>{files.batch ? d.drawing : `${d.drawGo} · ${creditsOf(graphicQuote(slots.length), p.lang)}`}</button>
      </div>
      <p className="cr-hint">{files.batch ? d.drawingNote : d.drawRules}</p>
      {error && <p className="cr-error" role="alert">{error}</p>}
    </div>
  )
}

export function GraphicsPanel(p: PanelProps & { apply: (v: Partial<DesignKit>) => void }) {
  const { d, kit, part, files, draft, apply } = p
  const [slot, setSlot] = useState<GraphicSlot | 'all'>('character')
  const a = files.assets
  const color = (k: 'frame' | 'badge' | 'button') => <ColorField label={d.color} value={kit[k].color} quick={quick(draft)} onChange={(c) => part(k, { color: c })} />
  return (
    <>
      <Tiles<GraphicSlot | 'all'> label={d.gTitle} value={slot} options={[['all', d.gAll], ...words(GRAPHIC_SLOTS, d.slots)]} onChange={setSlot}>
        {(s, w) => (
          <span className="cr-tile-pic">
            {s === 'all' || (s === 'character' && !kit.character.asset) ? <img src={s === 'all' ? '/creator/letters.webp' : '/creator/rabbit.webp'} alt="" />
              : <Mini part={s === 'headline' ? 'text' : s} kit={slotKit(kit)} assets={a} words={s === 'badge' ? d.sample.badge : s === 'headline' ? d.sample.tile : d.sample.cta} label={w} />}
          </span>
        )}
      </Tiles>
      {slot === 'all' ? (
        <section className="cr-slot">
          <p className="cr-muted">{d.gAllNote}</p>
          <DrawBox key="all" p={p} slots={FULL_SET} ph={d.ideaPh.all} />
        </section>
      ) : (
        <section className="cr-slot">
          <p className="cr-muted">{d.slotNote[slot]}</p>
          {slot === 'frame' && <><Tiles label={d.builtIn} value={kit.frame.kind} options={words(FRAME_KINDS, d.frames)} onChange={(kind) => part('frame', { kind })}>{(k, w) => <Mini part="frame" kit={{ ...kit, frame: { ...kit.frame, kind: k } }} assets={a} words="" label={w} />}</Tiles>{kit.frame.kind !== 'none' && kit.frame.kind !== 'own' && color('frame')}</>}
          {slot === 'badge' && <><Tiles label={d.builtIn} value={kit.badge.kind} options={words(BADGE_KINDS, d.badges)} onChange={(kind) => part('badge', { kind })}>{(k, w) => <Mini part="badge" kit={{ ...kit, badge: { ...kit.badge, kind: k } }} assets={a} words={d.sample.badge} label={w} />}</Tiles>{kit.badge.kind !== 'none' && kit.badge.kind !== 'own' && color('badge')}</>}
          {slot === 'button' && <><Tiles label={d.builtIn} value={kit.button.kind} options={words(BUTTON_KINDS, d.buttons)} onChange={(kind) => part('button', { kind })}>{(k, w) => <Mini part="button" kit={{ ...kit, button: { ...kit.button, kind: k } }} assets={a} words={d.sample.cta} label={w} />}</Tiles>{kit.button.kind !== 'none' && kit.button.kind !== 'own' && color('button')}</>}
          {slot === 'end' && <><Seg label={d.builtIn} value={kit.end.kind === 'own' ? 'own' : kit.end.kind} options={[['none', d.ends.none], ['color', d.ends.color], ...(kit.end.asset ? [['own', d.ends.own] as const] : [])]} onChange={(kind) => part('end', { kind })} />{kit.end.kind === 'color' && <ColorField label={d.color} value={kit.end.color} quick={quick(draft)} onChange={(c) => part('end', { color: c })} />}</>}
          {slot === 'character' && kit.character.asset && (
            <>
              <Seg label={d.mode} value={kit.character.mode} options={words(['sticker', 'scene'] as const, d.modes)} onChange={(mode) => part('character', { mode })} note={kit.character.mode === 'scene' ? d.sceneNote : undefined} />
              {kit.character.mode === 'sticker' && (
                <div className="cr-row">
                  <Seg label={d.side} value={kit.character.side} options={words(['left', 'right'] as const, d.sides)} onChange={(side) => part('character', { side })} />
                  <Slider label={d.size} value={kit.character.size} min={18} max={60} onChange={(size) => part('character', { size })} />
                </div>
              )}
            </>
          )}
          {(files.items ?? []).some((i) => i.slot === slot) && <h3 className="cr-label">{d.mine}</h3>}
          <Shelf p={p} slot={slot} value={graphicOf(kit, slot)} onPick={(id) => apply(withGraphic(kit, slot, id))} />
          <DrawBox key={slot} p={p} slots={[slot]} ph={d.ideaPh[slot]} />
          <details className="cr-more">
            <summary>{d.uploadOwn}</summary>
            <Upload key={slot} p={p} slot={slot} cut={slot !== 'end'} label={d.upload} hint={d.ownHint} onDone={(i) => apply(withGraphic(kit, slot, i.id))} />
          </details>
        </section>
      )}
    </>
  )
}

// ─── Style ───────────────────────────────────────────────────────────────────────────────────────
function References({ p, urls, setUrls }: { p: PanelProps; urls: Record<string, string>; setUrls: (v: Record<string, string>) => void }) {
  const { d, draft, set, rights, setRights } = p
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function add(file: File) {
    setBusy(true); setError(null)
    const start = await api<{ path: string; uploadUrl: string }>('/api/creator/upload', 'POST', { type: file.type, size: file.size })
    const put = start.ok ? await fetch(start.data.uploadUrl, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file }).catch(() => null) : null
    const done = start.ok && put?.ok ? await api<{ path: string }>('/api/creator/upload/confirm', 'POST', { path: start.data.path }) : null
    setBusy(false)
    if (!done?.ok) { setError(errorText(d, start.ok ? 'missing' : start.code)); return }
    setUrls({ ...urls, [done.data.path]: file.type.startsWith('image/') ? URL.createObjectURL(file) : '' })
    set('references', [...draft.references, done.data.path])
  }
  return (
    <div className="cr-set">
      <h3 className="cr-label">{d.refs}</h3>
      <p className="cr-hint">{d.refsHint}</p>
      <ul className="cr-shelf">
        {draft.references.map((r) => (
          <li key={r}>
            <span className="cr-shelf-i">{urls[r] && !/\.(mp4|mov|webm|pdf)$/.test(r) ? <img src={urls[r]} alt="" /> : urls[r] ? <video src={urls[r]} muted playsInline preload="metadata" /> : r.split('.').pop()?.toUpperCase()}</span>
            <button type="button" className="cr-shelf-x" aria-label={d.del} onClick={() => set('references', draft.references.filter((x) => x !== r))}>×</button>
          </li>
        ))}
        {draft.references.length < DESIGN_LIMITS.references && <li><button type="button" className="cr-shelf-i add" disabled={busy} onClick={() => (rights ? input.current?.click() : setError(d.rightsFirst))}>{busy ? d.uploading : `+ ${d.addRef}`}</button></li>}
      </ul>
      <input ref={input} type="file" hidden accept={[...INPUT_LIMITS.image.mimes, ...INPUT_LIMITS.video.mimes].join(',')} aria-label={d.refs} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f) }} />
      <Tick checked={rights} onChange={(v) => { setRights(v); setError(null) }}>{d.rights}</Tick>
      {error && <p className="cr-error" role="alert">{error}</p>}
    </div>
  )
}

export function StylePanel(p: PanelProps & { urls: Record<string, string>; setUrls: (v: Record<string, string>) => void }) {
  const { t, d, draft, set } = p
  return (
    <>
      <label className="cr-label" htmlFor="d-style">{d.words}</label>
      <p className="cr-hint">{d.wordsHint}</p>
      <textarea id="d-style" className="cr-field" rows={4} maxLength={DESIGN_LIMITS.style} value={draft.style} placeholder={t.dStylePh} onChange={(e) => set('style', e.target.value)} />
      <fieldset className="cr-set">
        <legend className="cr-label">{d.colors}</legend>
        <div className="cr-colors">
          {draft.colors.map((c, i) => (
            <span key={i}>
              <input type="color" value={c} aria-label={`${d.colors} ${i + 1}`} onChange={(e) => set('colors', draft.colors.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" aria-label={`${t.remove} ${c}`} onClick={() => set('colors', draft.colors.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
          {draft.colors.length < DESIGN_LIMITS.colors && <button type="button" className="cr-link" onClick={() => set('colors', [...draft.colors, '#e0317f'])}>{t.dAddColor}</button>}
        </div>
      </fieldset>
      <References p={p} urls={p.urls} setUrls={p.setUrls} />
      <Seg label={t.dTone} value={draft.tone} options={words(TONES, t.tones)} onChange={(v) => set('tone', v)} />
      <details className="cr-more">
        <summary>{d.advanced}</summary>
        <label className="cr-label" htmlFor="d-desc">{t.dDesc}</label>
        <input id="d-desc" className="cr-field" maxLength={DESIGN_LIMITS.description} value={draft.description} onChange={(e) => set('description', e.target.value)} />
        <label className="cr-label" htmlFor="d-cap">{t.dCaption}</label>
        <textarea id="d-cap" className="cr-field" rows={2} maxLength={DESIGN_LIMITS.captionStyle} value={draft.captionStyle} onChange={(e) => set('captionStyle', e.target.value)} />
        <label className="cr-label" htmlFor="d-bans">{t.dBans}</label>
        <textarea id="d-bans" className="cr-field" rows={2} maxLength={DESIGN_LIMITS.bans} value={draft.bans} onChange={(e) => set('bans', e.target.value)} />
        <div className="cr-row">
          <div className="cr-set">
            <label className="cr-label" htmlFor="d-cat">{t.dCategory}</label>
            <select id="d-cat" className="cr-field" value={draft.category} onChange={(e) => set('category', e.target.value as Draft['category'])}>{DESIGN_CATEGORIES.map((x) => <option key={x} value={x}>{t.cats[x]}</option>)}</select>
          </div>
          <div className="cr-set">
            <label className="cr-label" htmlFor="d-lang">{t.dLang}</label>
            <select id="d-lang" className="cr-field" value={draft.language} onChange={(e) => set('language', e.target.value as Draft['language'])}>{CAPTION_LANGS.map((x) => <option key={x} value={x}>{t.langs[x]}</option>)}</select>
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
      </details>
    </>
  )
}
