'use client'

// Content Creator editor — the small controls every panel is made of. Each one shows what it does:
// colours are dots, fonts are written in themselves, effects are small pictures.
import { useId, useRef, type ReactNode } from 'react'
import { FONT_LIBRARY } from '@/lib/creator/font-metrics'
import { colorOf, fontRef, libraryFont, type Color, type DesignKit, type Paint } from '@/lib/creator/kit'
import { fontFamily } from '@/lib/creator/kit-dom'
import { KitFonts, type PreviewAssets } from '../KitPreview'
import type { EditorCopy } from './copy-editor'

const ICONS = {
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6', redo: 'm15 7 5 5-5 5M20 12H10a6 6 0 0 0-6 6', play: 'M7 4.500v15l12-7.500Z', stop: 'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500',
  menu: 'M4 7h16M4 12h16M4 17h16', bin: 'M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10 11v5M14 11v5', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', open: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.700-1.500',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6 6 18', more: 'M5 12h.01M12 12h.01M19 12h.01', search: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13ZM15.500 15.500 20 20',
  brand: 'M12 3.500a8.500 8.500 0 1 0 0 17c1.600 0 2-1 1.600-2.200-.5-1.600.4-2.800 2-2.800h1.900c1.700 0 3-1.200 3-3.500 0-4.700-3.800-8.500-8.500-8.500ZM7.500 12h.01M9.500 8h.01M14.500 8h.01', templates: 'M4 4h7v16H4zM14 4h6v7h-6zM14 14h6v6h-6z',
  elements: 'M8 3.500 12.500 11h-9zM17 4.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7ZM4.500 14.500h6v6h-6zM17 14l1.200 2.600 2.800.3-2.100 1.900.6 2.700-2.500-1.400-2.500 1.400.6-2.700-2.100-1.900 2.800-.3z', text: 'M5 7V5h14v2M12 5v14M9 19h6',
  modules: 'M4 5h16v6H4zM4 14h9v5H4zM16 14h4v5h-4z', photos: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500h.01', draw: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19 4 20ZM14 6.500 17.500 10', mine: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20c.6-3.800 3.500-6 7.500-6s6.900 2.200 7.500 6',
  ai: 'M12 3c.7 5 3.500 7.800 8.500 8.500-5 .7-7.800 3.500-8.500 8.500-.7-5-3.500-7.800-8.500-8.500C8.500 10.800 11.300 8 12 3ZM19 3v4M21 5h-4', up: 'M12 19V6M6.500 11 12 5.500 17.500 11', down: 'M12 5v13M6.500 13 12 18.500 17.500 13',
  left: 'M5 6h14M5 10h9M5 14h14M5 18h9', center: 'M5 6h14M7.500 10h9M5 14h14M7.500 18h9', right: 'M5 6h14M10 10h9M5 14h14M10 18h9', flip: 'M12 4v16M9 7 4 17h5zM15 7l5 10h-5z', eye: 'M3 12c2.500-4 5.500-6 9-6s6.500 2 9 6c-2.500 4-5.500 6-9 6s-6.500-2-9-6ZM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', shop: 'M5 9h14l-1 11H6zM9 11V7a3 3 0 0 1 6 0v4', download: 'M12 4v11M7 10.500l5 5 5-5M5 20h14', wand: 'M4 20 15 9M17 3v4M15 5h4M19 11v3M17.500 12.500h3', type: 'M4 19 9.500 5h1L16 19M6 14h8M19 9v10M17 19h4',
} as const
export type IconId = keyof typeof ICONS
export const Icon = ({ id }: { id: IconId }) => <svg className="ce-i" viewBox="0 0 24 24" data-fill={id === 'play' || id === 'stop' || undefined} aria-hidden><path d={ICONS[id]} /></svg>

export function Tool({ icon, label, on, onClick, disabled, words = false, children }: { icon?: IconId; label: string; on?: boolean; onClick: () => void; disabled?: boolean; words?: boolean; children?: ReactNode }) {
  return <button type="button" className="ce-tool" aria-label={label} title={label} aria-pressed={on} disabled={disabled} onClick={onClick}>{icon && <Icon id={icon} />}{children}{words && <span>{label}</span>}</button>
}

export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="ce-row" role="group" aria-label={label}><p>{label}</p>{children}</div>

export function Slide({ label, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void }) {
  return <label className="ce-slide"><span>{label}</span><output>{Math.round(value * 10) / 10}{unit}</output><input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} /></label>
}

export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void }) {
  return <div className="ce-seg" role="group" aria-label={label}>{options.map(([v, w]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{w}</button>)}</div>
}
export function Tiles<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: readonly (readonly [T, ReactNode, string])[]; onChange: (v: T) => void }) {
  return <div className="ce-tiles" role="group" aria-label={label}>{options.map(([v, pic, w]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}><span aria-hidden>{pic}</span>{w}</button>)}</div>
}
export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="ce-check"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>
}

/** The brand's colours first, then any colour at all. */
export function Swatches({ label, kit, value, onChange, extra }: { label: string; kit: Pick<DesignKit, 'colors'>; value: Color | null; onChange: (c: Color) => void; extra?: readonly string[] }) {
  const id = useId()
  const now = value ? colorOf(kit, value) : '#000000'
  return (
    <div className="ce-swatches" role="group" aria-label={label}>
      {kit.colors.map((c, i) => <button key={i} type="button" style={{ background: c }} aria-pressed={value === `@${i}`} aria-label={`${label} ${c}`} onClick={() => onChange(`@${i}`)} />)}
      {['#ffffff', '#0d0c0b', ...(extra ?? [])].filter((c) => !kit.colors.includes(c)).map((c) => <button key={c} type="button" style={{ background: c }} aria-pressed={value === c} aria-label={`${label} ${c}`} onClick={() => onChange(c)} />)}
      <label className="ce-any" htmlFor={id} data-on={(value !== null && value[0] !== '@' && !['#ffffff', '#0d0c0b'].includes(value)) || undefined}><input id={id} type="color" value={now} aria-label={label} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}
/** One colour, or a colour that flows into another one. */
export function PaintPicker({ kit, value, onChange, e }: { kit: Pick<DesignKit, 'colors'>; value: Paint; onChange: (p: Paint) => void; e: EditorCopy }) {
  return (
    <>
      <Row label={value.b ? e.from : e.color}><Swatches label={e.color} kit={kit} value={value.a} onChange={(a) => onChange({ ...value, a })} /></Row>
      <Check label={e.gradient} value={!!value.b} onChange={(on) => onChange({ ...value, b: on ? (value.a === '@1' ? '@0' : '@1') : null })} />
      {value.b && <>
        <Row label={e.to}><Swatches label={e.to} kit={kit} value={value.b} onChange={(b) => onChange({ ...value, b })} /></Row>
        <Slide label={e.angle} value={value.angle} min={0} max={360} step={15} unit="°" onChange={(angle) => onChange({ ...value, angle })} />
      </>}
      <Slide label={e.solidity} value={value.oa} min={0} max={100} unit=" %" onChange={(oa) => onChange({ ...value, oa, ob: value.b ? value.ob : oa })} />
      {value.b && <Slide label={e.solidityTo} value={value.ob} min={0} max={100} unit=" %" onChange={(ob) => onChange({ ...value, ob })} />}
    </>
  )
}

export const LibraryNames = () => FONT_LIBRARY.map((f) => <style key={f.id} href={`kn-${f.id}`} precedence="default">{`@font-face{font-family:"kn-${f.id}";src:url("/creator/fonts/${f.id}-name.woff2");font-display:swap}`}</style>)
export const fontName = (ref: string, kit: DesignKit, assets: PreviewAssets) => { const r = fontRef(kit, ref); return libraryFont(r)?.name ?? assets[r]?.name ?? r }

/** Every font written in itself: the brand kit's two, the owner's own, the library. */
export function FontPicker({ kit, assets, value, onChange, e, brand = true }: { kit: DesignKit; assets: PreviewAssets; value: string; onChange: (ref: string) => void; e: EditorCopy; brand?: boolean }) {
  const own = Object.values(assets).filter((a) => a.slot === 'font' && a.font)
  const row = (ref: string, face: string, name: string, small?: string) => <button key={ref} type="button" aria-pressed={value === ref} style={{ fontFamily: `"${face}"` }} onClick={() => onChange(ref)}>{name}{small && <small>{small}</small>}</button>
  const faceOf = (ref: string) => (libraryFont(ref) ? `kn-${ref}` : fontFamily(ref))
  return (
    <div className="ce-fonts" role="group" aria-label={e.font}>
      <LibraryNames />
      <KitFonts refs={own.map((a) => a.id)} assets={assets} />
      {brand && (['@0', '@1'] as const).map((r) => row(r, faceOf(fontRef(kit, r)), fontName(r, kit, assets), r === '@0' ? e.titleFont : e.textFont))}
      {own.map((a) => row(a.id, fontFamily(a.id), a.name, e.yourFont))}
      {FONT_LIBRARY.map((f) => row(f.id, `kn-${f.id}`, f.name))}
    </div>
  )
}

/** A button that opens the file window. */
export function FilePick({ label, accept, onFile, className = 'cm-pill plain sm', disabled, children }: { label: string; accept: string; onFile: (f: File) => void; className?: string; disabled?: boolean; children?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  return <>
    <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>{children ?? label}</button>
    <input ref={input} type="file" hidden accept={accept} aria-label={label} onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) onFile(f) }} />
  </>
}
