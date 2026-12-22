'use client'

// Content Creator — small controls of the design editor. Every choice shows what it does: a shape, a
// face, a live miniature, never a bare list of words.
import { useId, type ReactNode } from 'react'
import { BADGES, BUTTONS, FRAMES } from '@/lib/creator/kit-svg'
import { DEFAULT_KIT, LOGO_PLACES, type DesignKit, type KitCanvas, type LogoPlace } from '@/lib/creator/kit'
import { KitPreview, type PreviewAssets, type SampleText } from '../KitPreview'

export function Seg<T extends string>({ label, value, options, onChange, note }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; note?: string }) {
  const id = useId()
  return (
    <fieldset className="cr-set">
      <legend className="cr-label">{label}</legend>
      <div className="cr-seg">
        {options.map(([v, words]) => (
          <label key={v} data-on={value === v || undefined}><input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />{words}</label>
        ))}
      </div>
      {note && <p className="cr-hint">{note}</p>}
    </fieldset>
  )
}

export function ColorField({ label, value, onChange, quick }: { label: string; value: string; onChange: (v: string) => void; quick: string[] }) {
  const id = useId()
  return (
    <div className="cr-set">
      <label className="cr-label" htmlFor={id}>{label}</label>
      <div className="cr-col">
        <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        {[...new Set(quick)].slice(0, 7).map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={c === value} style={{ background: c }} onClick={() => onChange(c)} />)}
      </div>
    </div>
  )
}

export function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = useId()
  return (
    <div className="cr-set">
      <label className="cr-label" htmlFor={id}>{label}: {value} %</label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

/** Six places on a little screen. */
export function PlacePicker({ label, value, words, onChange }: { label: string; value: LogoPlace; words: Record<LogoPlace, string>; onChange: (v: LogoPlace) => void }) {
  const id = useId()
  return (
    <fieldset className="cr-set">
      <legend className="cr-label">{label}</legend>
      <div className="cr-place">
        {LOGO_PLACES.map((p) => <label key={p} data-p={p} data-on={value === p || undefined} title={words[p]}><input type="radio" name={id} checked={value === p} onChange={() => onChange(p)} aria-label={words[p]} /></label>)}
      </div>
      <p className="cr-hint">{words[value]}</p>
    </fieldset>
  )
}

export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="cr-consent"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
}

// ─── Live miniatures ─────────────────────────────────────────────────────────────────────────────
const WIDE: KitCanvas = { width: 640, height: 360, safe: { top: 0.08, bottom: 0.08, side: 0.06 } }
const TALL: KitCanvas = { width: 1080, height: 1350, safe: { top: 0.06, bottom: 0.06, side: 0.06 } }
const SQUARE: KitCanvas = { width: 330, height: 330, safe: { top: 0.1, bottom: 0.1, side: 0.1 } }
export const TILE_BG = '#8f8578'

type Part = 'text' | 'frame' | 'badge' | 'button' | 'end' | 'character'
const NOTHING: DesignKit = { ...DEFAULT_KIT, badge: { ...DEFAULT_KIT.badge, kind: 'none' } }

/** One part of a kit by itself, drawn by the very layout the finished piece uses. */
export function Mini({ part, kit, assets, words, label }: { part: Part; kit: DesignKit; assets: PreviewAssets; words: string; label: string }) {
  const at = (role: SampleText['role']): SampleText[] => [{ role, text: words, start: 0, end: 0 }]
  if (part === 'text') return <KitPreview label={label} canvas={WIDE} seconds={0} bg={{ color: TILE_BG }} assets={assets} texts={at('headline')} kit={{ ...NOTHING, text: { ...kit.text, place: 'middle', align: 'center' } }} />
  if (part === 'frame') return <KitPreview label={label} canvas={TALL} seconds={0} bg={{ src: '/quante/hlina-mlha-foto.webp' }} assets={assets} texts={[]} kit={{ ...NOTHING, frame: kit.frame }} />
  if (part === 'badge') return <KitPreview label={label} canvas={BADGE} seconds={0} bg={{ color: TILE_BG }} assets={assets} texts={at('badge')} kit={{ ...NOTHING, text: kit.text, badge: kit.badge }} />
  if (part === 'button') return <KitPreview label={label} canvas={WIDE} seconds={0} bg={{ color: TILE_BG }} assets={assets} texts={at('cta')} kit={{ ...NOTHING, text: { ...kit.text, align: 'center' }, button: kit.button }} />
  if (part === 'character') return <KitPreview label={label} canvas={SQUARE} seconds={0} bg={{ color: TILE_BG }} assets={assets} texts={[]} kit={{ ...NOTHING, character: { ...kit.character, mode: 'sticker', size: 60 } }} />
  return <KitPreview label={label} canvas={TALL} seconds={6} still={5.9} bg={{ src: '/quante/hlina-mlha-foto.webp' }} assets={assets} texts={at('cta')} kit={{ ...NOTHING, text: kit.text, button: kit.button, end: kit.end, logo: kit.logo }} />
}
/** The badge is a fifth of the width, so its tile shows only the corner it sits in. */
const BADGE: KitCanvas = { width: 520, height: 300, safe: { top: 0.3, bottom: 0.1, side: 0.39 } }

export function Tiles<T extends string>({ label, value, options, onChange, children, wide }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; children: (v: T, words: string) => ReactNode; wide?: boolean }) {
  const id = useId()
  return (
    <fieldset className="cr-set">
      <legend className="cr-label">{label}</legend>
      <div className={`cr-tiles${wide ? ' wide' : ''}`}>
        {options.map(([v, words]) => (
          <label key={v} className="cr-tile" data-on={value === v || undefined}>
            <input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />
            {children(v, words)}
            <span>{words}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const without = <T extends string>(list: readonly T[]) => list.filter((x) => x !== 'own')
export const FRAME_KINDS = without(FRAMES)
export const BADGE_KINDS = without(BADGES)
export const BUTTON_KINDS = without(BUTTONS)
