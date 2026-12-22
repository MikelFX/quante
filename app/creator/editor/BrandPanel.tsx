'use client'

// Content Creator editor — the Brand kit: colours, two fonts and the logo in one place. Whatever is on
// the canvas is built from them, so a change here is a change everywhere. It can be filled in from the
// address of the owner's own shop.
import { useState } from 'react'
import { NO_LOOK, dropColor, type AssetSlot, type DesignKit, type Look } from '@/lib/creator/kit'
import { DESIGN_LIMITS, TONES, type Design } from '@/lib/creator/model'
import type { PreviewAssets } from '../KitPreview'
import type { CreatorCopy } from '../copy'
import type { Item } from '../designs/useAssets'
import { Check, FilePick, FontPicker, Icon, Row, Seg, Slide, Swatches, fontName } from './controls'
import type { EditorCopy } from './copy-editor'
import type { Change } from './state'

/** How AI films, writes and shares: what a design is besides its look. */
export type Meta = Pick<Design, 'description' | 'style' | 'tone' | 'formats' | 'bans' | 'references' | 'captionStyle' | 'language' | 'category'>
export const LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml'
export const MOVING_TYPES = 'image/gif,image/apng,image/png,video/webm,video/mp4,video/quicktime'
export const FONT_TYPES = '.ttf,.otf'

export function BrandPanel({ e, t, kit, assets, items, change, meta, setMeta, signedIn, loginUrl, busy, cutOut, setCutOut, onUpload, onShop, shop, onDrawFont, onLogo, onPhoto }: {
  e: EditorCopy; t: CreatorCopy; kit: DesignKit; assets: PreviewAssets; items: Item[]; change: Change; meta: Meta; setMeta: (m: Partial<Meta>) => void
  signedIn: boolean; loginUrl: string; busy: AssetSlot | null; cutOut: boolean; setCutOut: (v: boolean) => void
  onUpload: (slot: AssetSlot, f: File, use: (id: string) => void) => void
  onShop: (url: string) => void; shop: { busy: boolean; said: string | null; error: string | null }
  /** Opens the drawing of a typeface; with an id, the one drawn before. */
  onDrawFont: (id: string | null) => void
  /** Puts the logo on the canvas. */
  onLogo: () => void; onPhoto: () => void
}) {
  const [url, setUrl] = useState('')
  const [mine, setMine] = useState(false)
  const [open, setOpen] = useState<0 | 1 | null>(null)
  const setColor = (i: number, c: string) => change((k) => ({ ...k, colors: k.colors.map((x, n) => (n === i ? c : x)) }), `col${i}`)
  const logos = items.filter((a) => a.slot === 'logo' && a.status === 'ready')
  const pic = (id: string | null) => (id ? assets[id]?.url : null)
  const drawn = (ref: string) => items.find((a) => a.id === ref && a.typed)
  const upload = (slot: AssetSlot, label: string, accept: string, use: (id: string) => void) => (signedIn
    ? <FilePick label={label} accept={accept} disabled={!!busy} onFile={(f) => onUpload(slot, f, use)}>{busy === slot ? e.uploading : label}</FilePick>
    : <a className="cr-link" href={loginUrl}>{e.signIn}</a>)
  const look = (k: keyof Look, min: number) => <Slide key={k} label={e.looks[k]} value={kit.look[k]} min={min} max={100} onChange={(v) => change((x) => ({ ...x, look: { ...x.look, [k]: v } }), `lk${k}`)} />

  return (
    <div className="ce-brand">
      <p className="ce-note">{e.brandLead}</p>

      <details className="ce-part-box" open={!kit.logo && !shop.said}>
        <summary><Icon id="shop" />{e.fromShop}</summary>
        {signedIn ? (
          <form className="ce-form" onSubmit={(ev) => { ev.preventDefault(); if (url.trim() && mine) onShop(url.trim()) }}>
            <input className="cr-field" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} aria-label={e.shopUrl} placeholder={e.shopUrl} value={url} maxLength={300} onChange={(ev) => setUrl(ev.target.value)} />
            <Check label={e.shopRights} value={mine} onChange={setMine} />
            <button className="cm-pill plain sm" disabled={!url.trim() || !mine || shop.busy}>{shop.busy ? e.shopReading : e.shopGo}</button>
          </form>
        ) : <p className="ce-note">{e.shopSignIn} <a className="cr-link" href={loginUrl}>{e.signIn}</a></p>}
        <p role="status" className="ce-note">{shop.said}</p>
        {shop.error && <p className="cr-error" role="alert">{shop.error}</p>}
      </details>

      <section>
        <h3>{e.colors}</h3>
        <div className="ce-colors">
          {kit.colors.map((c, i) => (
            <span key={i} style={{ background: c }}>
              <input type="color" value={c} aria-label={`${e.color} ${i + 1}`} onChange={(ev) => setColor(i, ev.target.value)} />
              {kit.colors.length > 1 && <button type="button" aria-label={`${e.removeColor} ${i + 1}`} onClick={() => change((k) => dropColor(k, i))}><Icon id="close" /></button>}
            </span>
          ))}
          {kit.colors.length < DESIGN_LIMITS.colors && <button type="button" className="ce-plus" aria-label={e.addColor} onClick={() => change((k) => ({ ...k, colors: [...k.colors, '#2f5bff'] }))}><Icon id="plus" /></button>}
        </div>
      </section>

      <section>
        <h3>{e.fonts}</h3>
        {([0, 1] as const).map((i) => {
          const ref = kit.fonts[i]
          return (
            <div key={i} className="ce-font-row">
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}><small>{i ? e.bodyText : e.headings}</small><b>{fontName(ref, kit, assets)}</b></button>
              {open === i && <>
                <FontPicker kit={kit} assets={assets} value={ref} brand={false} e={e} onChange={(id) => change((k) => ({ ...k, fonts: i ? [k.fonts[0], id] : [id, k.fonts[1]] }))} />
                {drawn(ref) && <button type="button" className="cr-link" onClick={() => onDrawFont(ref)}>{e.editFont}</button>}
              </>}
            </div>
          )
        })}
        <div className="ce-btns">
          <button type="button" className="cm-pill plain sm" onClick={() => onDrawFont(null)}><Icon id="type" />{e.drawFont}</button>
          {upload('font', e.uploadFont, FONT_TYPES, (id) => change((k) => ({ ...k, fonts: [id, k.fonts[1]] })))}
        </div>
        <p className="ce-note">{e.fontHint}. {signedIn && e.rights}</p>
      </section>

      <section>
        <h3>{e.logo}</h3>
        <div className="ce-logos">
          {([['logo', e.logoStill, e.logoHint, LOGO_TYPES], ['moving', e.logoMoving, e.movingHint, MOVING_TYPES]] as const).map(([key, label, hint, types]) => (
            <div key={key}>
              <span className="ce-logo" data-dark={(kit[key] && assets[kit[key] as string]?.ink === '#0d0c0b') || undefined}>{pic(kit[key]) ? <img src={pic(kit[key]) as string} alt={label} /> : <small>{label}</small>}</span>
              {upload(key === 'logo' ? 'logo' : 'logoMotion', kit[key] ? e.change : e.upload, types, (id) => change((k) => ({ ...k, [key]: id })))}
              {kit[key] && <button type="button" className="cr-link" onClick={() => change((k) => ({ ...k, [key]: null }))}>{e.remove}</button>}
              <p className="ce-note">{hint}</p>
            </div>
          ))}
        </div>
        {(kit.logo || kit.moving) && <button type="button" className="cm-pill plain sm" onClick={onLogo}>{e.putLogo}</button>}
        {signedIn && <><Check label={e.cutOut} value={cutOut} onChange={setCutOut} /><p className="ce-note">{e.rights}</p></>}
        {logos.length > 1 && <Row label={e.myLogos}><div className="ce-mini">{logos.map((a) => <button key={a.id} type="button" aria-pressed={kit.logo === a.id} aria-label={a.name} onClick={() => change((k) => ({ ...k, logo: a.id }))}>{a.url && <img src={a.url} alt="" />}</button>)}</div></Row>}
      </section>

      <section>
        <h3>{e.backdrop}</h3>
        <Seg label={e.backdrop} value={kit.back.kind} options={(['sample', 'photo', 'color', 'none'] as const).map((b) => [b, e.backs[b]] as const)} onChange={(kind) => { change((k) => ({ ...k, back: { ...k.back, kind } })); if (kind === 'photo' && !kit.back.asset) onPhoto() }} />
        {kit.back.kind === 'color' && <Row label={e.color}><Swatches label={e.backdrop} kit={kit} value={kit.back.color} onChange={(color) => change((k) => ({ ...k, back: { ...k.back, color } }), 'back')} /></Row>}
        {kit.back.kind === 'photo' && <button type="button" className="cr-link" onClick={onPhoto}>{kit.back.asset ? e.changePhoto : e.uploadPhoto}</button>}
        <p className="ce-note">{e.backNote}</p>
        <details><summary>{e.look}</summary>
          {look('light', -100)}{look('contrast', -100)}{look('color', -100)}{look('warm', -100)}{look('vignette', 0)}
          {Object.values(kit.look).some(Boolean) && <button type="button" className="cr-link" onClick={() => change((k) => ({ ...k, look: NO_LOOK }))}>{e.tOriginal}</button>}
        </details>
      </section>

      <section>
        <details><summary>{e.aiStyle}</summary>
          <label className="ce-lab">{e.styleWords}<textarea className="cr-field" rows={4} maxLength={DESIGN_LIMITS.style} placeholder={t.dStylePh} value={meta.style} onChange={(ev) => setMeta({ style: ev.target.value })} /></label>
          <p className="ce-note">{e.styleNote}</p>
          <label className="ce-lab">{t.dBans}<input className="cr-field" maxLength={DESIGN_LIMITS.bans} value={meta.bans} onChange={(ev) => setMeta({ bans: ev.target.value })} /></label>
          <label className="ce-lab">{t.dCaption}<input className="cr-field" maxLength={DESIGN_LIMITS.captionStyle} value={meta.captionStyle} onChange={(ev) => setMeta({ captionStyle: ev.target.value })} /></label>
          <label className="ce-lab">{t.dTone}<select className="cr-field" value={meta.tone} onChange={(ev) => setMeta({ tone: ev.target.value as Meta['tone'] })}>{TONES.map((x) => <option key={x} value={x}>{t.tones[x]}</option>)}</select></label>
          <label className="ce-lab">{t.dLang}<select className="cr-field" value={meta.language} onChange={(ev) => setMeta({ language: ev.target.value as Meta['language'] })}>{Object.entries(t.langs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </details>
      </section>
    </div>
  )
}
