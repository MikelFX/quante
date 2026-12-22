'use client'

// Content Creator editor — what can be done with the picked thing: one row of tools, each opening a
// small panel. Words, shapes, drawings, pictures and frames have their own tools; moving, order,
// opacity and "Edit with AI" are the same for all.
import { ACCENTS, MASKS, SHADOWS, colorOf, type AssetSlot, type Color, type DesignKit, type Layer, type Paint, type Shadow, type TextLayer, type TextRole } from '@/lib/creator/kit'
import { TEXT_ROLES, align, edit, giveRole, isBackdrop, join, layerOf, reorder, split, writeText, fitBox, type Align } from '@/lib/creator/kit-edit'
import type { KitCanvas, Rect } from '@/lib/creator/kit-layout'
import { ENTERS, EXITS, LOOPS } from '@/lib/creator/kit-motion'
import { FRAMES, PLATES, SHAPE_HAS, plateSvg, svgUri, frameSvg } from '@/lib/creator/kit-svg'
import type { PreviewAssets } from '../KitPreview'
import { Check, FontPicker, Icon, PaintPicker, Row, Seg, Slide, Swatches, Tiles, Tool, fontName } from './controls'
import type { EditorCopy } from './copy-editor'
import type { Change } from './state'

export type PanelId = 'font' | 'color' | 'effect' | 'plate' | 'form' | 'line' | 'role' | 'motion' | 'order' | 'mask'
/** Shapes that are one line: they have a colour and a thickness, never a filled inside with an edge. */
const PLAIN = ['line', 'arrow', 'curl', 'scribble', 'dots', 'stripes', 'rays', 'grid', 'check', 'cross']

const uniq = (l: (string | null)[]) => [...new Set(l.filter((c): c is string => !!c))]
/** The colours a drawing is made of, in the order they were used. */
const inksOf = (l: Layer): Color[] => (l.kind === 'art' ? uniq(l.paths.flatMap((p) => [p.fill?.a ?? null, p.fill?.b ?? null, p.line.w ? p.line.c : null])).slice(0, 8) : [])
const inked = (l: Layer, from: Color, to: Color): Layer => l.kind !== 'art' ? l : { ...l, paths: l.paths.map((p) => ({ ...p, fill: p.fill && { ...p.fill, a: p.fill.a === from ? to : p.fill.a, b: p.fill.b === from ? to : p.fill.b }, line: p.line.c === from ? { ...p.line, c: to } : p.line })) }

export function Toolbar({ e, kit, assets, sel, cv, places, panel, setPanel, change, onWrite, onPicture, onAi, onCopy, onDelete, onSel, onShow, onBack, video }: {
  e: EditorCopy; kit: DesignKit; assets: PreviewAssets; sel: string[]; cv: KitCanvas; places: Map<string, Rect>; panel: PanelId | null; setPanel: (p: PanelId | null) => void
  change: Change; onWrite: (id: string) => void; onPicture: (id: string, slot: AssetSlot) => void; onAi: () => void; onCopy: () => void; onDelete: () => void; onSel: (ids: string[]) => void
  /** Plays the picked thing once, to show a movement. */
  onShow: () => void; /** Makes a picture the background. */ onBack: (id: string) => void; video: boolean
}) {
  const picked = sel.map((id) => layerOf(kit, id)).filter((l): l is Layer => !!l)
  if (!picked.length) return null
  const one = picked.length === 1 ? picked[0] : null
  const first = picked[0]
  const ids = sel.join()
  const put = (f: (l: Layer) => Layer, key?: string) => change((k) => edit(k, sel, f), key && `${key}:${ids}`)
  const words = (f: (l: TextLayer) => Partial<TextLayer>, key?: string, fits = false) => change((k) => edit(k, sel, (l) => { if (l.kind !== 'text') return l; const n = { ...l, ...f(l) } as TextLayer; return fits && n.role === 'own' && !n.under ? fitBox(k, n, assets) : n }), key && `${key}:${ids}`)
  const locked = picked.every((l) => l.lock)
  const joined = picked.length > 1 && !!first.group && picked.every((l) => l.group === first.group)
  const open = (p: PanelId) => setPanel(panel === p ? null : p)
  const shadow = 'shadow' in first ? first.shadow : null
  const fill: Paint | null = one?.kind === 'text' || one?.kind === 'shape' ? one.fill : null
  const dot = (c: Color) => <i className="ce-dot" style={{ background: colorOf(kit, c) }} />

  const shadowRows = shadow && <>
    <Tiles label={e.shadow} value={shadow.kind} onChange={(kind) => { put((l) => ('shadow' in l ? { ...l, shadow: { ...l.shadow, kind: kind as Shadow['kind'], c: kind === 'glow' && l.shadow.c === '#000000' ? '#ffd23f' : l.shadow.c } } as Layer : l)) }}
      options={SHADOWS.map((s) => [s, <b key={s} className="ce-fx" data-fx={s}>{one?.kind === 'text' ? 'Aa' : ''}</b>, e.shadows[s]] as const)} />
    {shadow.kind !== 'none' && <>
      <Row label={shadow.kind === 'glow' ? e.lightColor : e.shadowColor}><Swatches label={e.shadowColor} kit={kit} value={shadow.c} extra={['#ffd23f']} onChange={(c) => put((l) => ('shadow' in l ? { ...l, shadow: { ...l.shadow, c } } as Layer : l), 'shc')} /></Row>
      <Slide label={e.size} value={shadow.size} min={1} max={100} onChange={(size) => put((l) => ('shadow' in l ? { ...l, shadow: { ...l.shadow, size } } as Layer : l), 'shs')} />
    </>}
  </>
  const outline = one?.kind === 'text' || one?.kind === 'image' ? one.outline : one?.kind === 'shape' ? one.line : null
  const lineRows = outline && <>
    <Slide label={e.outline} value={outline.w} min={0} max={100} onChange={(w) => put((l) => (l.kind === 'shape' ? { ...l, line: { ...l.line, w } } : l.kind === 'text' || l.kind === 'image' ? { ...l, outline: { ...l.outline, w } } as Layer : l), 'olw')} />
    {outline.w > 0 && <Row label={e.outlineColor}><Swatches label={e.outlineColor} kit={kit} value={outline.c} onChange={(c) => put((l) => (l.kind === 'shape' ? { ...l, line: { ...l.line, c } } : l.kind === 'text' || l.kind === 'image' ? { ...l, outline: { ...l.outline, c } } as Layer : l), 'olc')} /></Row>}
  </>

  return (
    <div className="ce-bar" role="toolbar" aria-label={e.tools}>
      <div className="ce-bar-in">
        <Tool icon="ai" label={e.editAi} words onClick={onAi}><i className="ce-ai-dot" /></Tool>
        {one?.kind === 'text' && <>
          <Tool icon="text" label={e.write} words onClick={() => onWrite(one.id)} />
          <Tool label={e.font} on={panel === 'font'} onClick={() => open('font')}><span className="ce-fname">{fontName(one.font, kit, assets)}</span></Tool>
          <span className="ce-step"><Tool icon="minus" label={e.smaller} onClick={() => words((l) => ({ cap: Math.max(14, Math.round(l.cap / 1.08)) }), 'cap', true)} /><output>{Math.round(one.cap)}</output><Tool icon="plus" label={e.bigger} onClick={() => words((l) => ({ cap: Math.min(420, Math.ceil(l.cap * 1.08)) }), 'cap', true)} /></span>
          <Tool label={e.color} on={panel === 'color'} onClick={() => open('color')}>{dot(one.fill.a)}</Tool>
          <Tool icon={one.align} label={e.align} onClick={() => words((l) => ({ align: l.align === 'left' ? 'center' : l.align === 'center' ? 'right' : 'left' }))} />
          <Tool label={e.effects} words on={panel === 'effect'} onClick={() => open('effect')} />
          <Tool label={e.plate} words on={panel === 'plate'} onClick={() => open('plate')} />
          <Tool label={e.spacing} words on={panel === 'form'} onClick={() => open('form')} />
          <Tool label={e.whatWords} words on={panel === 'role'} onClick={() => open('role')} />
        </>}
        {one?.kind === 'shape' && <>
          <Tool label={e.color} on={panel === 'color'} onClick={() => open('color')}>{dot(one.fill.a)}</Tool>
          {!PLAIN.includes(one.shape) && <Tool label={e.outline} words on={panel === 'line'} onClick={() => open('line')} />}
          {(SHAPE_HAS[one.shape]?.radius || SHAPE_HAS[one.shape]?.detail) && <Tool label={e.form} words on={panel === 'form'} onClick={() => open('form')} />}
          <Tool label={e.shadow} words on={panel === 'effect'} onClick={() => open('effect')} />
        </>}
        {one?.kind === 'art' && <>
          <Tool label={e.colors} on={panel === 'color'} onClick={() => open('color')}>{inksOf(one).slice(0, 3).map((c) => <i key={c} className="ce-dot" style={{ background: colorOf(kit, c) }} />)}</Tool>
          <Tool label={e.shadow} words on={panel === 'effect'} onClick={() => open('effect')} />
          <Tool icon="flip" label={e.flip} onClick={() => put((l) => (l.kind === 'art' ? { ...l, flip: !l.flip } : l))} />
        </>}
        {one?.kind === 'image' && <>
          <Tool icon="photos" label={one.logo ? e.changeLogo : e.changePhoto} words onClick={() => onPicture(one.id, one.logo ? 'logo' : 'photo')} />
          {one.asset && !one.logo && <Tool label={e.asBack} words onClick={() => onBack(one.id)} />}
          <Tool label={e.crop} words on={panel === 'mask'} onClick={() => open('mask')} />
          <Tool label={e.outline} words on={panel === 'line'} onClick={() => open('line')} />
          <Tool label={e.shadow} words on={panel === 'effect'} onClick={() => open('effect')} />
          <Tool icon="flip" label={e.flip} onClick={() => put((l) => (l.kind === 'image' ? { ...l, flip: !l.flip } : l))} />
        </>}
        {one?.kind === 'frame' && <Tool label={e.color} words on={panel === 'form'} onClick={() => open('form')}>{dot(one.color)}</Tool>}
        {picked.length > 1 && <Tool label={joined ? e.ungroup : e.group} words onClick={() => { change(joined ? split(kit, sel) : join(kit, sel)) }} />}
        {video && <Tool label={e.motion} words on={panel === 'motion'} onClick={() => open('motion')} />}
        <Tool label={e.order} words on={panel === 'order'} onClick={() => open('order')} />
        <span className="ce-bar-end">
        <Tool icon="copy" label={e.duplicate} onClick={onCopy} />
        <Tool icon={locked ? 'lock' : 'open'} label={locked ? e.unlock : e.lock} on={locked} onClick={() => put((l) => ({ ...l, lock: !locked }))} />
        <Tool icon="bin" label={e.remove} onClick={onDelete} />
        </span>
      </div>
      {panel && (
        <div className="ce-pop" role="dialog" aria-label={e.panels[panel]}>
          <header><b>{e.panels[panel]}</b><button type="button" className="ce-x" aria-label={e.close} onClick={() => setPanel(null)}><Icon id="close" /></button></header>
          <div className="ce-pop-in">
            {panel === 'font' && one?.kind === 'text' && <FontPicker kit={kit} assets={assets} value={one.font} e={e} onChange={(font) => words(() => ({ font }), undefined, true)} />}
            {panel === 'color' && fill && <PaintPicker kit={kit} value={fill} e={e} onChange={(p) => put((l) => (l.kind === 'text' || l.kind === 'shape' ? { ...l, fill: p } as Layer : l), 'fill')} />}
            {panel === 'color' && one?.kind === 'text' && <Row label={e.accent}>
              <Seg label={e.accent} value={one.accent.mode} options={ACCENTS.map((a) => [a, e.accents[a]] as const)} onChange={(mode) => words((l) => ({ accent: { ...l.accent, mode } }))} />
              {one.accent.mode !== 'none' && <Swatches label={e.accent} kit={kit} value={one.accent.c} onChange={(c) => words((l) => ({ accent: { ...l.accent, c } }), 'acc')} />}
            </Row>}
            {panel === 'color' && one?.kind === 'art' && inksOf(one).map((c, i) => <Row key={i} label={`${e.color} ${i + 1}`}><Swatches label={`${e.color} ${i + 1}`} kit={kit} value={c} onChange={(to) => put((l) => inked(l, c, to), 'ink')} /></Row>)}
            {panel === 'effect' && <>{shadowRows}{one?.kind === 'text' && <>{lineRows}<Check label={e.hollow} value={one.hollow} onChange={(hollow) => words((l) => ({ hollow, outline: hollow && !l.outline.w ? { ...l.outline, w: 16, c: l.fill.a } : l.outline }))} /></>}</>}
            {panel === 'line' && lineRows}
            {panel === 'plate' && one?.kind === 'text' && <>
              <Tiles label={e.plate} value={one.plate.kind} onChange={(kind) => words((l) => ({ plate: { ...l.plate, kind } }))}
                options={PLATES.filter((p) => p !== 'own').map((p) => [p, p === 'none' ? 'Aa' : p === 'lines' ? <b key={p} className="ce-lines"><i /><i /></b> : p === 'underline' ? <u key={p}>Aa</u> : <img key={p} src={svgUri(plateSvg(p, 100, p === 'circle' || p === 'seal' ? 100 : 48, { a: '#1d1b18', b: null, oa: 100, ob: 100, angle: 0 }, { w: 0, c: '#000000' }, 12, 0.5))} alt="" />, e.plates[p]] as const)} />
              {one.plate.kind !== 'none' && <>
                <PaintPicker kit={kit} value={one.plate.fill} e={e} onChange={(fill) => words((l) => ({ plate: { ...l.plate, fill } }), 'plf')} />
                <Slide label={e.padding} value={one.plate.pad} min={0} max={300} unit=" %" onChange={(pad) => words((l) => ({ plate: { ...l.plate, pad } }), 'plp')} />
                {(one.plate.kind === 'box' || one.plate.kind === 'lines') && <Slide label={e.radius} value={one.plate.radius} min={0} max={100} onChange={(radius) => words((l) => ({ plate: { ...l.plate, radius } }), 'plr')} />}
              </>}
            </>}
            {panel === 'form' && one?.kind === 'text' && <>
              <Check label={e.upper} value={one.upper} onChange={(upper) => words(() => ({ upper }), undefined, true)} />
              <Slide label={e.letterGap} value={one.spacing} min={-8} max={60} onChange={(spacing) => words(() => ({ spacing }), 'sp', true)} />
              <Slide label={e.lineGap} value={one.line} min={60} max={200} unit=" %" onChange={(line) => words(() => ({ line }), 'ln', true)} />
              <Slide label={e.curve} value={one.curve} min={-100} max={100} onChange={(curve) => words(() => ({ curve: Math.abs(curve) < 4 ? 0 : curve }), 'cu')} />
              <Seg label={e.vertical} value={one.valign} options={(['top', 'middle', 'bottom'] as const).map((v) => [v, e.valigns[v]] as const)} onChange={(valign) => words(() => ({ valign }))} />
            </>}
            {panel === 'form' && one?.kind === 'shape' && <>
              {SHAPE_HAS[one.shape]?.radius && <Slide label={e.radius} value={one.radius} min={0} max={100} onChange={(radius) => put((l) => (l.kind === 'shape' ? { ...l, radius } : l), 'rad')} />}
              {SHAPE_HAS[one.shape]?.detail && <Slide label={e.detail} value={one.detail} min={0} max={100} onChange={(detail) => put((l) => (l.kind === 'shape' ? { ...l, detail } : l), 'det')} />}
            </>}
            {panel === 'form' && one?.kind === 'frame' && <>
              <Tiles label={e.frame} value={one.frame} onChange={(frame) => put((l) => (l.kind === 'frame' ? { ...l, frame } : l))} options={FRAMES.filter((f) => f !== 'own').map((f) => [f, <img key={f} src={svgUri(frameSvg(f, 360, 450, '#1d1b18', 160))} alt="" />, e.frames[f]] as const)} />
              <Row label={e.color}><Swatches label={e.color} kit={kit} value={one.color} onChange={(color) => put((l) => (l.kind === 'frame' ? { ...l, color } : l), 'frc')} /></Row>
              <Slide label={e.thickness} value={one.thick} min={30} max={250} unit=" %" onChange={(thick) => put((l) => (l.kind === 'frame' ? { ...l, thick } : l), 'frt')} />
            </>}
            {panel === 'mask' && one?.kind === 'image' && <>
              <Seg label={e.crop} value={one.mask} options={MASKS.map((m) => [m, e.masks[m]] as const)} onChange={(mask) => put((l) => (l.kind === 'image' ? { ...l, mask, cover: mask !== 'none' ? true : l.cover } : l))} />
              {one.mask === 'round' && <Slide label={e.radius} value={one.radius} min={0} max={50} onChange={(radius) => put((l) => (l.kind === 'image' ? { ...l, radius } : l), 'imr')} />}
              <Check label={e.fillBox} value={one.cover} onChange={(cover) => put((l) => (l.kind === 'image' ? { ...l, cover, mask: cover ? l.mask : 'none' } : l))} />
              <Seg label={e.tint} value={one.tint} options={(['none', 'white', 'black'] as const).map((v) => [v, e.tints[v]] as const)} onChange={(tint) => put((l) => (l.kind === 'image' ? { ...l, tint } : l))} />
            </>}
            {panel === 'role' && one?.kind === 'text' && <>
              <p className="ce-note">{e.whatWordsNote}</p>
              <Tiles label={e.whatWords} value={one.role} options={(['own', ...TEXT_ROLES] as const).map((r) => [r, null, e.roles[r]] as const)}
                onChange={(r) => change((k) => (r === 'own' ? writeText(k, one.id, e.sampleOf[one.role === 'own' ? 'headline' : one.role], assets) : giveRole(k, one.id, r as TextRole)))} />
            </>}
            {panel === 'motion' && <>
              <Row label={e.moveIn}><Tiles label={e.moveIn} value={first.anim.in} onChange={(v) => { put((l) => ({ ...l, anim: { ...l.anim, in: v } })); onShow() }} options={ENTERS.filter((x) => one?.kind === 'text' || (x !== 'type' && x !== 'words')).map((x) => [x, null, e.enters[x]] as const)} /></Row>
              {first.anim.in !== 'none' && <Slide label={e.speed} value={first.anim.inD} min={0.1} max={2} step={0.1} unit=" s" onChange={(inD) => put((l) => ({ ...l, anim: { ...l.anim, inD } }), 'ind')} />}
              <Row label={e.moveOn}><Tiles label={e.moveOn} value={first.anim.loop} onChange={(v) => { put((l) => ({ ...l, anim: { ...l.anim, loop: v } })); onShow() }} options={LOOPS.map((x) => [x, null, e.loops[x]] as const)} /></Row>
              {first.anim.loop !== 'none' && <><Slide label={e.strength} value={first.anim.amp} min={5} max={100} onChange={(amp) => put((l) => ({ ...l, anim: { ...l.anim, amp } }), 'amp')} /><Slide label={e.every} value={first.anim.every} min={0.6} max={20} step={0.2} unit=" s" onChange={(every) => put((l) => ({ ...l, anim: { ...l.anim, every } }), 'evr')} /></>}
              <Row label={e.moveOut}><Tiles label={e.moveOut} value={first.anim.out} onChange={(v) => put((l) => ({ ...l, anim: { ...l.anim, out: v } }))} options={EXITS.map((x) => [x, null, e.enters[x]] as const)} /></Row>
              {one && 'follow' in one && one.follow && <Check label={e.followWords} value onChange={() => put((l) => ({ ...l, follow: null }))} />}
            </>}
            {panel === 'order' && <>
              <div className="ce-four">{(['front', 'up', 'down', 'back'] as const).map((o) => <button key={o} type="button" onClick={() => change((k) => reorder(k, sel, o))}>{e.orders[o]}</button>)}</div>
              {!picked.every(isBackdrop) && <Row label={e.alignTo}><div className="ce-four six">{(['left', 'centre', 'right', 'top', 'middle', 'bottom'] as Align[]).map((a) => <button key={a} type="button" onClick={() => change((k) => align(k, cv, new Map(sel.map((id) => [id, places.get(id) as Rect]).filter((x) => x[1]) as [string, Rect][]), a))}>{e.aligns[a]}</button>)}</div></Row>}
              <Slide label={e.solidity} value={first.opacity} min={5} max={100} unit=" %" onChange={(opacity) => put((l) => ({ ...l, opacity }), 'op')} />
              <Seg label={e.showOn} value={first.on} options={(['both', 'video', 'photo'] as const).map((v) => [v, e.showOns[v]] as const)} onChange={(on) => put((l) => ({ ...l, on }))} />
              {one?.group && <button type="button" className="cr-link" onClick={() => { const g = kit.layers.filter((l) => l.group === one.group).map((l) => l.id); change(split(kit, g)); onSel([one.id]) }}>{e.ungroup}</button>}
            </>}
          </div>
        </div>
      )}
    </div>
  )
}
